/**
 * Kapture / Maya — Mock webhook server for Vapi tool calls.
 *
 * Run:
 *   npm install express
 *   node server.js
 *   ngrok http 3000        # gives you a public HTTPS URL for Vapi
 *
 * Vapi POSTs tool calls to /webhook/<tool_name> with a body shaped like:
 *   { "message": { "toolCalls": [ { "id": "...", "function": { "name": "...", "arguments": {...} } } ] } }
 * We respond with:
 *   { "results": [ { "toolCallId": "...", "result": "<string or JSON>" } ] }
 * which is the format Vapi expects back.
 */

require("dotenv").config();

const express = require("express");
const app = express();
app.use(express.json({ limit: "1mb" }));

// --- tiny in-memory "database" for the demo -------------------------------
const MOCK_ACCOUNT = {
  name: "Rahul Sharma",
  phone: "+91XXXXXXXXXX",
  dob: "1999-01-15",         // January 15, 1999 in ISO format
  pan_last4: "1234",         // last 4 digits
  aadhaar_last4: "5678",     // last 4 digits
  account_id: "ACC-1001",
  overdue_amount: 8499,
  overdue_days: 12,
  due_date: "2026-08-02",
};

const callLog = [];           // append-only log of every tool call and disposition
const MAX_LOG_SIZE = 1000;    // prevent unbounded memory growth

// --- Utility Functions ---

function maskName(name) {
  if (!name || typeof name !== "string") return "****";
  const parts = name.split(" ");
  return parts.map((p) => p[0] + "*".repeat(Math.max(p.length - 1, 0))).join(" ");
}

function maskPhone(phone) {
  if (!phone || typeof phone !== "string") return "****";
  return phone.slice(0, 3) + "****" + phone.slice(-2);
}

function extractCalls(req) {
  // Support both the Vapi toolCalls shape and a flat body for easy curl testing.
  const toolCalls = req.body?.message?.toolCalls;
  if (toolCalls && Array.isArray(toolCalls)) {
    return toolCalls.map((tc) => ({
      id: tc.id || "local-test",
      name: tc.function?.name,
      args: tc.function?.arguments || {},
    }));
  }
  return [{ id: "local-test", name: req.body?.name, args: req.body?.arguments || req.body || {} }];
}

function respond(res, id, resultObj) {
  const timestamp = new Date().toISOString();
  const toolCallId = id || "local-test";
  console.log(`[${timestamp}] -> result:`, JSON.stringify(resultObj));
  res.json({
    results: [{
      toolCallId,
      result: JSON.stringify(resultObj),
    }],
  });
}

function logToCallLog(entry) {
  // Add timestamp if not already present
  if (!entry.timestamp) {
    entry.timestamp = new Date().toISOString();
  }
  callLog.push(entry);
  
  // Keep log bounded
  if (callLog.length > MAX_LOG_SIZE) {
    callLog.shift();
  }
}

// --- verify_customer --------------------------------------------------------
// SECURITY: This is the sole gating function for authentication.
// It enforces a strict name + identifier match to prevent third-party access.
// Requirements:
// - Name must EXACTLY match "Rahul Sharma"
// - DOB must match "1999-01-15"
// - PAN_LAST4 must match "1234"
// - AADHAAR_LAST4 must match "5678"
app.post("/webhook/verify_customer", (req, res) => {
  try {
    const [call] = extractCalls(req);
    const { claimed_name, verification_type, verification_value } = call.args;
    
    // Input validation
    if (!claimed_name || typeof claimed_name !== "string") {
      return respond(res, call.id, {
        verified: false,
        message: "Customer verification failed.",
      });
    }
    if (!verification_type || !["DOB", "PAN_LAST4", "AADHAAR_LAST4"].includes(verification_type)) {
      return respond(res, call.id, {
        verified: false,
        message: "Customer verification failed.",
      });
    }
    if (!verification_value || typeof verification_value !== "string") {
      return respond(res, call.id, {
        verified: false,
        message: "Customer verification failed.",
      });
    }

    console.log(`[verify_customer] Attempting verification for: ${verification_type}`);

    // STEP 1: Name must EXACTLY match (case-insensitive but full name match)
    const nameMatchesExact = claimed_name.toLowerCase().trim() === MOCK_ACCOUNT.name.toLowerCase();
    
    if (!nameMatchesExact) {
      console.log(`[verify_customer] Name verification FAILED: "${claimed_name}" != "${MOCK_ACCOUNT.name}"`);
      logToCallLog({
        type: "VERIFICATION_ATTEMPT",
        verification_type,
        verified: false,
        reason: "Name mismatch",
      });
      return respond(res, call.id, {
        verified: false,
        message: "Customer verification failed.",
      });
    }

    // STEP 2: Verify the identifier based on type
    let identifierMatches = false;
    
    if (verification_type === "DOB") {
      identifierMatches = verification_value === MOCK_ACCOUNT.dob;
      console.log(`[verify_customer] DOB check: "${verification_value}" === "${MOCK_ACCOUNT.dob}" -> ${identifierMatches}`);
    } else if (verification_type === "PAN_LAST4") {
      identifierMatches = verification_value === MOCK_ACCOUNT.pan_last4;
      console.log(`[verify_customer] PAN check: "${verification_value}" === "${MOCK_ACCOUNT.pan_last4}" -> ${identifierMatches}`);
    } else if (verification_type === "AADHAAR_LAST4") {
      identifierMatches = verification_value === MOCK_ACCOUNT.aadhaar_last4;
      console.log(`[verify_customer] Aadhaar check: "${verification_value}" === "${MOCK_ACCOUNT.aadhaar_last4}" -> ${identifierMatches}`);
    }

    // STEP 3: Return result
    if (identifierMatches) {
      console.log(`[verify_customer] ✓ Verification SUCCESSFUL for ${verification_type}`);
      logToCallLog({
        type: "VERIFICATION_ATTEMPT",
        verification_type,
        verified: true,
      });
      return respond(res, call.id, {
        verified: true,
        message: "Customer identity verified successfully.",
        customer_id: MOCK_ACCOUNT.account_id,
      });
    } else {
      console.log(`[verify_customer] ✗ Verification FAILED for ${verification_type}`);
      logToCallLog({
        type: "VERIFICATION_ATTEMPT",
        verification_type,
        verified: false,
        reason: "Identifier mismatch",
      });
      return respond(res, call.id, {
        verified: false,
        message: "Customer verification failed.",
      });
    }
  } catch (error) {
    console.error("verify_customer error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

// --- log_promise_to_pay ------------------------------------------------------
app.post("/webhook/log_promise_to_pay", (req, res) => {
  try {
    const [call] = extractCalls(req);
    const { ptp_date, ptp_amount, is_partial } = call.args;

    // Input validation
    if (!ptp_date || !/^\d{4}-\d{2}-\d{2}$/.test(ptp_date)) {
      return respond(res, call.id, {
        status: "failure",
        error: "Invalid ptp_date format (expected YYYY-MM-DD)",
      });
    }
    if (typeof ptp_amount !== "number" || ptp_amount <= 0) {
      return respond(res, call.id, {
        status: "failure",
        error: "Invalid ptp_amount (must be a positive number)",
      });
    }
    if (typeof is_partial !== "boolean") {
      return respond(res, call.id, {
        status: "failure",
        error: "Invalid is_partial (must be boolean)",
      });
    }

    console.log(`[log_promise_to_pay] date=${ptp_date} amount=${ptp_amount} partial=${is_partial}`);

    const ptp_id = `PTP-${Date.now()}`;
    const entry = {
      type: "PTP",
      ptp_id,
      ptp_date,
      ptp_amount,
      is_partial,
    };
    logToCallLog(entry);

    respond(res, call.id, { status: "logged", ptp_id });
  } catch (error) {
    console.error("log_promise_to_pay error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

// --- send_payment_link -------------------------------------------------------
app.post("/webhook/send_payment_link", (req, res) => {
  try {
    const [call] = extractCalls(req);
    const { amount, channel } = call.args;

    // Input validation
    if (typeof amount !== "number" || amount <= 0) {
      return respond(res, call.id, {
        status: "failure",
        error: "Invalid amount",
      });
    }
    if (!channel || !["SMS", "WHATSAPP"].includes(channel)) {
      return respond(res, call.id, {
        status: "failure",
        error: "Invalid channel (must be SMS or WHATSAPP)",
      });
    }

    console.log(`[send_payment_link] amount=${amount} channel=${channel}`);

    const mockLink = `https://pay.kapturefinance.mock/${MOCK_ACCOUNT.account_id}?amt=${amount}&ts=${Date.now()}`;
    
    logToCallLog({
      type: "PAYMENT_LINK_SENT",
      channel,
      amount,
      masked_recipient: maskPhone(MOCK_ACCOUNT.phone),
    });

    respond(res, call.id, { status: "sent", channel, link: mockLink });
  } catch (error) {
    console.error("send_payment_link error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

// --- escalate_to_agent --------------------------------------------------------
app.post("/webhook/escalate_to_agent", (req, res) => {
  try {
    const [call] = extractCalls(req);
    const { reason, notes } = call.args;

    // Input validation
    const validReasons = ["DISPUTE", "HARDSHIP_BEYOND_AUTHORITY", "CUSTOMER_REQUESTED_HUMAN", "OTHER"];
    if (!reason || !validReasons.includes(reason)) {
      return respond(res, call.id, {
        status: "failure",
        error: `Invalid reason (must be one of: ${validReasons.join(", ")})`,
      });
    }
    if (typeof notes !== "string") {
      return respond(res, call.id, {
        status: "failure",
        error: "Invalid notes (must be a string)",
      });
    }

    console.log(`[escalate_to_agent] reason=${reason}`);

    const ticket_id = `ESC-${Date.now()}`;
    logToCallLog({
      type: "ESCALATION",
      reason,
      notes,
      ticket_id,
    });

    respond(res, call.id, { status: "escalated", ticket_id });
  } catch (error) {
    console.error("escalate_to_agent error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

// --- mark_disposition ----------------------------------------------------------
// CRITICAL: Every call must end with exactly one disposition.
// This is the audit trail for compliance and collections metrics.
app.post("/webhook/mark_disposition", (req, res) => {
  try {
    const [call] = extractCalls(req);
    const { status, notes } = call.args;

    // Input validation
    const validStatuses = [
      "PTP_COLLECTED",
      "ALREADY_PAID",
      "DISPUTE_ESCALATED",
      "HARDSHIP_ESCALATED",
      "WRONG_NUMBER",
      "CALLBACK_REQUESTED",
      "DO_NOT_CALL",
      "AUTH_FAILED",
      "ABUSIVE_HANGUP",
      "NO_INPUT",
      "NO_RESOLUTION",
    ];
    if (!status || !validStatuses.includes(status)) {
      return respond(res, call.id, {
        status: "failure",
        error: `Invalid status (must be one of: ${validStatuses.join(", ")})`,
      });
    }
    if (typeof notes !== "string") {
      return respond(res, call.id, {
        status: "failure",
        error: "Invalid notes",
      });
    }

    console.log(`[mark_disposition] status=${status}`);

    logToCallLog({
      type: "DISPOSITION",
      status,
      notes,
    });

    respond(res, call.id, { status: "recorded" });
  } catch (error) {
    console.error("mark_disposition error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
});

// --- debug endpoint to view call log -----------------------------------------------
app.get("/debug/log", (_req, res) => {
  res.json({
    timestamp: new Date().toISOString(),
    call_count: callLog.length,
    events: callLog,
  });
});

// --- health check endpoint -------------------------------------------------------
app.get("/health", (_req, res) => {
  res.json({ status: "ok", timestamp: new Date().toISOString() });
});

// --- 404 handler for unknown tools ------------------------------------------------
app.post("/webhook/:tool", (req, res) => {
  const { tool } = req.params;
  console.warn(`[404] Unknown tool called: ${tool}`);
  res.status(404).json({
    error: `Unknown tool: ${tool}. Available tools: verify_customer, log_promise_to_pay, send_payment_link, escalate_to_agent, mark_disposition`,
  });
});

// --- Global error handler --------------------------------------------------------
app.use((err, _req, res, _next) => {
  console.error("Unhandled error:", err);
  res.status(500).json({ error: "Internal server error" });
});

const PORT = process.env.PORT || 3000;
const server = app.listen(PORT, () => {
  console.log(`
╔════════════════════════════════════════════════════════╗
║  Kapture Maya Collections Voicebot                     ║
║  Mock Webhook Server                                   ║
╠════════════════════════════════════════════════════════╣
║  Server listening on port ${PORT}
║                                                        ║
║  Endpoints:                                            ║
║    POST /webhook/verify_customer                       ║
║    POST /webhook/log_promise_to_pay                    ║
║    POST /webhook/send_payment_link                     ║
║    POST /webhook/escalate_to_agent                     ║
║    POST /webhook/mark_disposition                      ║
║    GET  /debug/log                                     ║
║    GET  /health                                        ║
║                                                        ║
║  To expose via ngrok:                                  ║
║    ngrok http ${PORT}
║                                                        ║
║  Copy the https:// URL from ngrok and configure it    ║
║  in Vapi by replacing {{BASE_URL}} in tool_definitions.║
╚════════════════════════════════════════════════════════╝
  `);
});

// Graceful shutdown
process.on("SIGTERM", () => {
  console.log("SIGTERM received, shutting down gracefully");
  server.close(() => {
    console.log("Server closed");
    process.exit(0);
  });
});
