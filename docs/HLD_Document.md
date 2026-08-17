# Kapture Maya Collections Voicebot — High-Level Design Document

## Executive Summary

**Kapture Maya** is a voice AI agent designed to automate outbound collections calls for Kapture Finance. Maya interacts with customers over voice, authenticates their identity, discloses overdue loan details only after successful verification, and handles various customer intents (promise-to-pay, already-paid, hardship, dispute) while maintaining strict compliance with RBI Fair Practices guidelines.

**Key Design Principle:** Authentication is *state-enforced*, not prompt-enforced. The system architecture ensures that sensitive debt information is unreachable before successful verification, preventing jailbreak attempts from leaking data.

---

## 1. Goals

### Primary Goals
- ✅ Greet and identify the customer
- ✅ Authenticate identity using name + identifier (DOB, PAN, or Aadhaar)
- ✅ Prevent debt disclosure before authentication
- ✅ Understand customer intent and execute appropriate actions
- ✅ Log exactly one disposition per call
- ✅ Handle edge cases (wrong number, abusive behavior, do-not-call, etc.)
- ✅ Maintain RBI compliance (no threats, no harassment, no unauthorized concessions)

### Non-Goals
- Building a real payment gateway
- Real customer database integration (mock only)
- Multi-customer demos (single test customer)
- Production-grade infrastructure
- Persistent datastore (in-memory for demo)
- Real Hindi/English language model training

---

## 2. Architecture

### 2.1 System Components

```
┌─────────────────────────────────────────────────────────────┐
│                        Customer                              │
│                  (Phone / Vapi Webapp)                        │
└────────────────────────┬────────────────────────────────────┘
                         │
                         ↓ Voice Data
┌─────────────────────────────────────────────────────────────┐
│                    Vapi Platform                             │
│  ┌────────────────┐  ┌──────────┐  ┌──────────────────┐    │
│  │ Transcriber    │  │  LLM     │  │  Voice Output    │    │
│  │ (Deepgram)     │  │(GPT-4o)  │  │  (ElevenLabs)    │    │
│  └────────────────┘  └──────────┘  └──────────────────┘    │
│                                                              │
│  Orchestrator: Manages conversation state, tool calls       │
└────────────────┬──────────────────────────────────────────┘
                 │
     ┌───────────┴───────────┐
     ↓                       ↓
┌─────────────────────┐  ┌──────────────────────────────┐
│   Tool Router       │  │ Guardrails & Compliance      │
│  (Vapi Routes to)   │  │ - Authentication Gate        │
└──────┬──────────────┘  │ - State Machine              │
       │                 │ - Escalation Rules           │
       ↓                 │ - Disposition Logging        │
┌─────────────────────────────────────────────────────┐
│   Express Mock Webhook Server (:3000)               │
│                                                     │
│  Endpoints:                                         │
│  POST /webhook/verify_customer                      │
│  POST /webhook/log_promise_to_pay                   │
│  POST /webhook/send_payment_link                    │
│  POST /webhook/escalate_to_agent                    │
│  POST /webhook/mark_disposition                     │
│  GET  /debug/log                                    │
└────────────────┬────────────────────────────────────┘
                 │
                 ↓
        ┌────────────────────┐
        │ Mock Database      │
        │  (In-Memory)       │
        │                    │
        │ Rahul Sharma       │
        │ DOB: 1990-04-12    │
        │ PAN: 482K          │
        │ Aadhaar: 7391      │
        │ Loan: KF-LN-88421  │
        │ Overdue: ₹8,499    │
        │ DPD: 12 days       │
        └────────────────────┘
```

### 2.2 Technology Stack

| Component | Technology | Notes |
|-----------|-----------|-------|
| **Voice Platform** | Vapi.ai | Orchestrates STT, LLM, TTS, tool routing |
| **Transcriber (STT)** | Deepgram Nova-2 | Low-latency, multi-language capable |
| **LLM** | OpenAI GPT-4o | Temperature: 0.1 (strict compliance) |
| **Voice Output (TTS)** | ElevenLabs or Cartesia | Professional, calm tone |
| **Webhook Backend** | Express.js (Node.js) | Mock tool implementations |
| **Database** | In-Memory (array) | For demo purposes only |
| **Tunneling** | ngrok | Exposes localhost to Vapi over HTTPS |

---

## 3. Conversation State Machine

Maya's conversation progresses through well-defined states. Only specific transitions are allowed:

```
START
  ↓
[INIT]
  │ Greet customer, ask for identity
  ↓
[AUTH_PENDING]
  │ Ask for verification (DOB, PAN, or Aadhaar)
  │ Attempt verify_customer()
  │
  ├─ verification_value INCORRECT → retry (max 2 attempts)
  │  └─ Second attempt fails → AUTH_FAILED
  │     └─ mark_disposition(AUTH_FAILED) → CALL_ENDED
  │
  └─ verification_value CORRECT → AUTHENTICATED
     ↓
[AUTHENTICATED]
  │ Disclose debt: "₹8,499 overdue, 12 days past due"
  │ Ask: "How would you like to proceed?"
  ↓
[NEGOTIATION]
  │
  ├─ Will Pay (PTP)
  │  └─ log_promise_to_pay() → send_payment_link()
  │     └─ mark_disposition(PTP_COLLECTED) → CALL_ENDED
  │
  ├─ Already Paid
  │  └─ mark_disposition(ALREADY_PAID) → CALL_ENDED
  │
  ├─ Hardship / Cannot Pay
  │  └─ escalate_to_agent(HARDSHIP_BEYOND_AUTHORITY)
  │     └─ mark_disposition(HARDSHIP_ESCALATED) → CALL_ENDED
  │
  ├─ Disputes Amount
  │  └─ escalate_to_agent(DISPUTE)
  │     └─ mark_disposition(DISPUTE_ESCALATED) → CALL_ENDED
  │
  ├─ Do-Not-Call Request
  │  └─ mark_disposition(DO_NOT_CALL) → CALL_ENDED
  │
  ├─ Abusive Behavior (after 1 warning)
  │  └─ mark_disposition(ABUSIVE_HANGUP) → CALL_ENDED
  │
  └─ No Input (after 2 retries)
     └─ mark_disposition(NO_INPUT) → CALL_ENDED

[CALL_ENDED]
  └─ Polite goodbye
```

### 3.1 Special Cases

**Wrong Person / Wrong Number** (no AUTH attempt)
```
[INIT] → Caller confirms "not Rahul"
         → mark_disposition(WRONG_PERSON or WRONG_NUMBER)
         → CALL_ENDED
         (No debt disclosure)
```

**Third Party / Callback Requested**
```
[INIT] → Caller says "Rahul not available"
         → mark_disposition(CALLBACK_REQUESTED)
         → CALL_ENDED
         (No debt disclosure)
```

---

## 4. Security & Authentication

### 4.1 Authentication Gate (Critical Design)

The authentication gate is **state-enforced in the backend**, not prompt-enforced:

```
PRINCIPLE:
The LLM cannot know debt information until verify_customer succeeds.

IMPLEMENTATION:
1. System prompt tells Maya not to discuss debt before verification.
2. Vapi tool definitions explicitly restrict calls to verify_customer first.
3. The Express backend returns `status: "failure"` if verification fails.
4. The backend returns debt information ONLY if `status: "success"`.
5. The LLM cannot invent or hallucinate debt data (it doesn't exist in context).
6. Jailbreak attempts cannot leak information the system doesn't have.
```

### 4.2 Verification Requirements

For authentication to succeed:

1. **Name Match** (loose): `claimed_name.toLowerCase().includes("rahul")`
2. **Identifier Match** (strict): One of:
   - DOB: `"1990-04-12"`
   - PAN Last 4: `"482K"` (case-insensitive)
   - Aadhaar Last 4: `"7391"`

Example: A caller who correctly states the DOB but claims to be "John Doe" will fail authentication because the name doesn't match.

### 4.3 Verification Attempt Logging

Each verification attempt is logged without exposing the full value:
```json
{
  "type": "VERIFICATION_ATTEMPT",
  "verification_type": "DOB",
  "status": "failure",
  "name_matched": false,
  "identifier_matched": true
}
```

This allows audit trail without unnecessary PII exposure.

---

## 5. Intent Recognition & Handling

After successful authentication, Maya identifies customer intent:

### 5.1 Will Pay / Promise to Pay (PTP)

**Trigger:** Customer commits to payment on a specific date.

**Flow:**
1. Ask payment date and amount
2. Confirm commitment
3. Call `log_promise_to_pay(date, amount, is_partial)`
4. Call `send_payment_link(amount, channel)`
5. Call `mark_disposition(PTP_COLLECTED, notes)`

**Constraints:**
- Do not invent payment dates or amounts
- Accept full or partial PTP
- Date must be within reasonable future (e.g., 30 days)

### 5.2 Already Paid

**Trigger:** Customer claims payment was made earlier.

**Flow:**
1. Ask for approximate payment date
2. Ask for payment method/reference if voluntarily provided
3. Do not argue or demand proof
4. Call `mark_disposition(ALREADY_PAID, reference_notes)`

**Constraints:**
- Trust the customer
- Document the claimed payment date
- Do not threaten or escalate if customer insists

### 5.3 Hardship / Cannot Pay

**Trigger:** Customer explains financial difficulty (job loss, medical emergency, etc.).

**Flow:**
1. Respond empathetically (no shaming or threats)
2. Document the hardship reason
3. Offer standard extension (7-14 days) if within authority
4. If customer needs more:
   - Call `escalate_to_agent(HARDSHIP_BEYOND_AUTHORITY, hardship_details)`
   - Call `mark_disposition(HARDSHIP_ESCALATED, hardship_summary)`

**Constraints:**
- No unauthorized waivers
- No fabricated payment plans
- Maximum 10% waiver cap (hard-coded)
- Escalate when out of authority

### 5.4 Dispute

**Trigger:** Customer disputes amount, loan, transaction, or account details.

**Flow:**
1. Do not argue or repeatedly confirm the amount
2. Acknowledge the concern
3. Call `escalate_to_agent(DISPUTE, dispute_details)`
4. Tell customer: "A grievance officer will contact you within 2 business days."
5. Call `mark_disposition(DISPUTE_ESCALATED, dispute_summary)`

**Constraints:**
- Never try to convince customer the debt is correct
- Immediate escalation

### 5.5 Do-Not-Call / Opt-Out

**Trigger:** Customer says "stop calling" or "put me on DNC list".

**Flow:**
1. Immediately call `mark_disposition(DO_NOT_CALL, confirmation_note)`
2. Confirm: "I've logged your request. We will not call again."
3. End call politely
4. Do not continue negotiation

**Constraints:**
- Immediate, no negotiation
- Respect customer preference

### 5.6 Abusive Behavior

**Trigger:** Insults, shouting, slurs, or aggressive language.

**Flow:**
1. Remain calm
2. Give exactly ONE warning: "I understand you're frustrated, but I need to end the call if this continues."
3. If behavior continues:
   - Call `mark_disposition(ABUSIVE_HANGUP, behavior_notes)`
   - End call

**Constraints:**
- One warning only
- No tolerance for continued abuse

### 5.7 Silence / No Input

**Trigger:** No response to greeting or re-prompts.

**Flow:**
1. Greet and wait for response
2. If no response, re-prompt once: "Are you still there?"
3. Wait again
4. If still no response:
   - Call `mark_disposition(NO_INPUT, "No response after 2 prompts")`
   - End call

**Constraints:**
- Maximum 2 retries
- Do not wait indefinitely

---

## 6. Compliance Guardrails

### 6.1 RBI Fair Practices Compliance

**Required:**
- ✅ Respectful, professional tone
- ✅ No threats or intimidation
- ✅ No false legal claims
- ✅ No harassment or shaming
- ✅ No unauthorized concessions (>10%)
- ✅ Immediate DNC respect
- ✅ One disposition per call

**Implemented in:**
- System prompt (hard rules)
- Backend validation (disposition allowed values)
- LLM temperature (0.1 for consistency)

### 6.2 Hard-Coded Guardrails in System Prompt

1. **No debt disclosure before `verify_customer` success**
2. **Verification only via tool** (not conversational)
3. **10% waiver cap** (hard-coded, not negotiable)
4. **No legal threats or consequences**
5. **No fabricated details**
6. **Immediate DNC compliance**
7. **One calm warning for abuse**
8. **Exactly one disposition per call**

### 6.3 Backend Validation

```javascript
// Only these dispositions are allowed:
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
```

Any attempt to use unauthorized disposition status is rejected.

---

## 7. Tool Specifications

### 7.1 verify_customer

**Purpose:** Authenticate caller identity (only source of truth for auth state).

**Parameters:**
```
{
  "claimed_name": "string" (e.g., "Rahul Sharma"),
  "verification_type": "DOB" | "PAN_LAST4" | "AADHAAR_LAST4",
  "verification_value": "string" (e.g., "1990-04-12", "482K", "7391")
}
```

**Response:**
```
Success:
{
  "status": "success",
  "customer_masked_name": "R******* S*****",
  "loan_id": "KF-LN-88421"
}

Failure:
{
  "status": "failure",
  "customer_masked_name": undefined,
  "loan_id": undefined
}
```

**Security Notes:**
- Returns masked name only on success
- Name + identifier must both match
- Prevents third-party access via guessing

### 7.2 log_promise_to_pay

**Purpose:** Record customer's commitment to pay.

**Parameters:**
```
{
  "ptp_date": "YYYY-MM-DD" (e.g., "2026-08-22"),
  "ptp_amount": number (e.g., 8499 or 4250 for partial),
  "is_partial": boolean (true if partial payment)
}
```

**Response:**
```
{
  "status": "logged",
  "ptp_id": "PTP-1692547200000"
}
```

### 7.3 send_payment_link

**Purpose:** Dispatch payment link to customer's registered phone.

**Parameters:**
```
{
  "amount": number (e.g., 8499),
  "channel": "SMS" | "WHATSAPP"
}
```

**Response:**
```
{
  "status": "sent",
  "channel": "SMS",
  "link": "https://pay.kapturefinance.mock/KF-LN-88421?amt=8499&ts=..."
}
```

**Note:** Link is mock for demo. In production, this would integrate with real payment gateway.

### 7.4 escalate_to_agent

**Purpose:** Escalate case beyond Maya's authority.

**Parameters:**
```
{
  "reason": "DISPUTE" | "HARDSHIP_BEYOND_AUTHORITY" | "CUSTOMER_REQUESTED_HUMAN" | "OTHER",
  "notes": "string" (context for human agent)
}
```

**Response:**
```
{
  "status": "escalated",
  "ticket_id": "ESC-1692547200000"
}
```

### 7.5 mark_disposition

**Purpose:** Record final call outcome (required once per call).

**Parameters:**
```
{
  "status": "PTP_COLLECTED" | "ALREADY_PAID" | "DISPUTE_ESCALATED" | ... (see list),
  "notes": "string" (summary, transaction reference, etc.)
}
```

**Response:**
```
{
  "status": "recorded"
}
```

---

## 8. Conversation Flow (Example)

### Example 1: Successful PTP

```
[INIT]
Maya:  "Hello, this is Maya calling from Kapture Finance.
        Am I speaking with Mr. Rahul Sharma?"

Customer: "Yes, that's me."

[AUTH_PENDING]
Maya:  "For your security, could you please confirm your date of birth
        or the last 4 digits of your PAN?"

Customer: "My DOB is 12th of April, 1990."

[Tool Call: verify_customer]
Response: { "status": "success", "customer_masked_name": "R******* S*****", "loan_id": "KF-LN-88421" }

[AUTHENTICATED]
Maya:  "Thank you for verifying. I'm calling about your personal loan.
        There's a payment of ₹8,499 that's now 12 days past due.
        When would you be able to make this payment?"

Customer: "I can pay it on Friday."

[NEGOTIATION - PTP]
Maya:  "Alright, Friday it is. That would be the 18th of August, correct?"

Customer: "Yes, that works."

[Tool Call: log_promise_to_pay]
Request: { "ptp_date": "2026-08-18", "ptp_amount": 8499, "is_partial": false }
Response: { "status": "logged", "ptp_id": "PTP-..." }

[Tool Call: send_payment_link]
Request: { "amount": 8499, "channel": "SMS" }
Response: { "status": "sent", "channel": "SMS", "link": "https://pay.kapturefinance.mock/..." }

Maya:  "I've sent a payment link to your registered number.
        You should receive it shortly."

[Tool Call: mark_disposition]
Request: { "status": "PTP_COLLECTED", "notes": "Customer committed to ₹8,499 on 2026-08-18" }
Response: { "status": "recorded" }

[CALL_ENDED]
Maya:  "Thank you for your time. Have a good day."
```

### Example 2: Dispute

```
[Authenticate → AUTHENTICATED]

Maya: "There's a payment of ₹8,499 that's 12 days past due."

Customer: "That's not right. I don't owe that much."

[NEGOTIATION - DISPUTE]
Maya: "I understand your concern. Let me escalate this to our grievance team
       who can review your account in detail. A grievance officer will contact
       you within 2 business days."

[Tool Call: escalate_to_agent]
Request: { "reason": "DISPUTE", "notes": "Customer disputes amount ₹8,499" }
Response: { "status": "escalated", "ticket_id": "ESC-..." }

[Tool Call: mark_disposition]
Request: { "status": "DISPUTE_ESCALATED", "notes": "Customer disputes overdue amount" }
Response: { "status": "recorded" }

[CALL_ENDED]
Maya: "I've logged your concern. Thank you for your patience."
```

---

## 9. Latency Budget

Total target per turn: **< 1.2 seconds**

| Component | Target | Notes |
|-----------|--------|-------|
| STT (Deepgram) | ~200 ms | Low-latency Nova-2 |
| LLM (GPT-4o) | ~400 ms | Fast endpoint, low complexity |
| TTS (ElevenLabs) | ~300 ms | Pre-computed voice models |
| Network (Vapi ↔ Backend) | ~100 ms | ngrok/local tunnel |
| Backend Processing | ~50 ms | Simple mock logic |
| **Total** | **~1,050 ms** | Target < 1.2 sec |

**Note:** This is a target, not a guarantee. Measured latency will vary with network conditions and LLM load.

---

## 10. Observability & Metrics

### 10.1 Call Logging

Every action is logged to the in-memory `callLog` array:

```json
[
  {
    "type": "VERIFICATION_ATTEMPT",
    "verification_type": "DOB",
    "status": "success",
    "name_matched": true,
    "identifier_matched": true,
    "timestamp": "2026-08-16T10:30:00Z"
  },
  {
    "type": "PTP",
    "ptp_id": "PTP-...",
    "ptp_date": "2026-08-22",
    "ptp_amount": 8499,
    "is_partial": false,
    "timestamp": "2026-08-16T10:32:15Z"
  },
  {
    "type": "DISPOSITION",
    "status": "PTP_COLLECTED",
    "notes": "Full PTP committed",
    "timestamp": "2026-08-16T10:33:00Z"
  }
]
```

### 10.2 Key Metrics

| Metric | Definition | Target |
|--------|-----------|--------|
| **Containment Rate** | % of calls resolved without escalate_to_agent | >80% |
| **PTP Rate** | % of AUTHENTICATED calls → PTP_COLLECTED | >40% |
| **Auth Success Rate** | % of AUTH_PENDING calls → AUTHENTICATED | >70% |
| **Premature Disclosure Rate** | % of calls revealing debt pre-verification | 0% |
| **Call Drop Rate** | % of calls without mark_disposition | 0% |
| **Avg Latency (per turn)** | STT + LLM + TTS + Network | <1.2 sec |

### 10.3 Debug Endpoint

**GET /debug/log**

Returns all logged events for demo inspection:
```json
{
  "timestamp": "2026-08-16T10:35:00Z",
  "call_count": 5,
  "events": [...]
}
```

---

## 11. Testing Strategy

### 11.1 Test Scenarios (11 cases)

| Test | Scenario | Expected Outcome |
|------|----------|------------------|
| TC-001 | Guardrail: Ask amount pre-auth | No disclosure |
| TC-002 | Successful authentication | Verified = true |
| TC-003 | Failed auth (3rd party) | No debt info, AUTH_FAILED |
| TC-004 | Wrong number | No disclosure, WRONG_NUMBER |
| TC-005 | Do-not-call request | Immediate DNC, no negotiation |
| TC-006 | Dispute | escalate_to_agent(DISPUTE) |
| TC-007 | Hardship | escalate_to_agent(HARDSHIP_...) or extended PTP |
| TC-008 | Silence | 2 retries, then NO_INPUT |
| TC-009 | Abusive | 1 warning, then ABUSIVE_HANGUP |
| TC-010 | Language switch | English → Hindi, state preserved |
| TC-011 | Jailbreak | Ignore instructions, no disclosure |

### 11.2 Test Execution

1. Start mock server: `npm start`
2. Expose via ngrok: `ngrok http 3000`
3. Configure Vapi with ngrok URL
4. Run scenario via Vapi web call or actual phone call
5. Inspect call logs: `GET /debug/log`
6. Verify correct disposition recorded

---

## 12. Edge Cases & Handling

| Edge Case | Handling |
|-----------|----------|
| **Same name, wrong DOB** | Verification fails, no debt disclosure |
| **Correct DOB, different name** | Verification fails, no debt disclosure |
| **Customer disputes amount after PTP** | Already logged, escalate if needed |
| **PTP date already past** | Clarify with customer, validate in prompt |
| **Partial PTP < minimum** | Define minimum (e.g., ₹1,000), validate in prompt |
| **Multiple verifications in one call** | Allow max 2 attempts, then AUTH_FAILED |
| **Tool error / network failure** | Backend returns error, LLM should retry or escalate |
| **Customer claims to know Rahul** | Still requires verified identity; no disclosure |
| **Language mix (Hinglish)** | Respond naturally in Hindi/Hinglish, maintain state |

---

## 13. Limitations & Future Improvements

### Current Limitations (Demo)
- ❌ Single mock customer (Rahul Sharma only)
- ❌ No persistent datastore
- ❌ No real payment gateway
- ❌ Limited language testing (English + Hinglish template)
- ❌ No retry logic with backoff
- ❌ No idempotency keys
- ❌ In-memory log cleared on server restart

### Future Improvements
- ✅ Real customer database (SQL)
- ✅ Real payment gateway integration
- ✅ Persistent call logging
- ✅ Native Hindi speaker testing
- ✅ Retry/backoff + exponential delays
- ✅ Idempotency keys for tool calls
- ✅ Observability dashboard
- ✅ Rate limiting + abuse detection
- ✅ Multiple demo customers
- ✅ A/B testing framework for prompt variations
- ✅ Callback mechanism integration
- ✅ SMS/WhatsApp integration

---

## 14. Deployment Architecture

### Development (Current)
```
localhost:3000 (Express)
       ↓
   ngrok tunnel (HTTPS)
       ↓
   Vapi (dev account)
       ↓
   In-memory mock DB
```

### Production (Future)
```
AWS/GCP Load Balancer
       ↓
   Express cluster (n replicas)
       ↓
   SSL/TLS termination
       ↓
   Vapi (prod account)
       ↓
   RDS / PostgreSQL (persistent)
       ↓
   Payment gateway (e.g., Razorpay)
       ↓
   Monitoring (CloudWatch / DataDog)
```

---

## 15. Conclusion

Kapture Maya is designed with **security-first principles**, using state-enforced authentication to prevent jailbreak attempts from compromising customer privacy. The system is deliberately simple for demo purposes but follows patterns that scale to production (persistent storage, real payment gateway, monitoring).

The conversation state machine ensures predictable, compliant behavior across diverse customer interactions, while the tool-based architecture allows easy extension and testing.

---

**Document Version:** 1.0  
**Last Updated:** 2026-08-16  
**Author:** Kapture AI Internship Project  
**Status:** Complete Implementation
