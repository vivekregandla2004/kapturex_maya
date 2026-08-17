# Kapture Maya — Outbound Collections Voice Agent

A production-architecture voice AI agent for collections calls using Vapi.ai. This project demonstrates state-enforced authentication, RBI compliance guardrails, and multi-flow conversation handling in a voice-first setting.

**Status:** ✅ Complete implementation with comprehensive documentation and test suite

---

## Table of Contents

1. [Overview](#overview)
2. [Architecture](#architecture)
3. [Features](#features)
4. [Tech Stack](#tech-stack)
5. [Project Structure](#project-structure)
6. [Setup](#setup)
7. [Environment Variables](#environment-variables)
8. [Running the Mock Server](#running-the-mock-server)
9. [Running ngrok](#running-ngrok)
10. [Vapi Configuration](#vapi-configuration)
11. [Tools](#tools)
12. [Security Model](#security-model)
13. [Test Scenarios](#test-scenarios)
14. [Demo Flows](#demo-flows)
15. [Debugging](#debugging)
16. [Known Limitations](#known-limitations)
17. [Future Improvements](#future-improvements)

---

## Overview

**Kapture Maya** is a voicebot designed to automate collections calls for Kapture Finance, a microfinance/lending company. Maya:

- ✅ Greets customers and verifies their identity
- ✅ Prevents debt disclosure before authentication (security-first design)
- ✅ Handles multiple customer intents: Promise-to-Pay (PTP), Already Paid, Hardship, Dispute, Do-Not-Call
- ✅ Logs exactly one disposition (outcome) per call
- ✅ Escalates cases beyond her authority
- ✅ Maintains strict RBI Fair Practices compliance
- ✅ Supports Hindi/Hinglish conversations

**Design Philosophy:** *Authentication is state-enforced in the backend, not prompt-enforced.* This means sensitive information is literally inaccessible to the LLM until verification succeeds, preventing jailbreak attempts from leaking data.

---

## Architecture

### High-Level Flow

```
Customer → Vapi (STT + LLM + TTS) → Express Mock Server → Mock Database
                ↓                                  ↑
         [Tool Routing]                    [Tool Responses]
```

### Components

1. **Vapi.ai Platform** - Voice orchestration layer handling STT, LLM, TTS, tool routing
2. **Deepgram Nova-2** - Transcriber (speech-to-text), low-latency, multi-language
3. **OpenAI GPT-4o** - Language model (temperature: 0.1 for strict compliance)
4. **ElevenLabs/Cartesia** - Text-to-speech (professional, calm voice)
5. **Express.js Backend** - Mock webhook server implementing 5 tool endpoints
6. **In-Memory Database** - Single test customer (Rahul Sharma) for demo
7. **ngrok Tunnel** - Exposes localhost to Vapi over HTTPS

See [System_Architecture.md](docs/System_Architecture.md) for detailed diagrams.

---

## Features

### Primary Features

✅ **Identity Verification**
- Customers verify via Name + one identifier (DOB, PAN Last 4, Aadhaar Last 4)
- Name-and-identifier match requirement prevents third-party access
- Masked customer name returned for confirmation

✅ **State-Enforced Authentication**
- Debt information unreachable before `verify_customer` tool succeeds
- LLM cannot invent or hallucinate loan details
- Jailbreak attempts cannot leak data system doesn't possess

✅ **Conversation State Machine**
- INIT → AUTH_PENDING → AUTHENTICATED → NEGOTIATION → CALL_ENDED
- Clear state transitions prevent unauthorized actions
- Each state has defined allowed operations

✅ **Intent Recognition & Handling**
- **Promise to Pay (PTP)**: Customer commits to payment date → logs PTP → sends payment link
- **Already Paid**: Customer claims earlier payment → trusts and documents
- **Hardship**: Job loss, medical emergency → standard extension or escalation
- **Dispute**: Customer disputes amount → immediate escalation to grievance team
- **Do-Not-Call**: Immediate compliance, no further negotiation
- **Abusive**: One warning, then call termination
- **No Input**: 2 retries, then call end

✅ **Compliance Guardrails**
- Hard-coded RBI Fair Practices rules in system prompt
- No threats, no harassment, no unauthorized concessions (>10% cap)
- Immediate DNC respect
- One disposition per call (audit trail)

✅ **Comprehensive Logging**
- Every action logged to append-only call log
- PII masking in logs (masked names, no full phone numbers)
- Bounded memory (max 1000 log entries)
- Debug endpoint for inspection: `GET /debug/log`

✅ **Multi-Language Support**
- English-first, with Hindi/Hinglish template
- Language switching within call preserves state and compliance
- Ready for native Hindi speaker testing

---

## Tech Stack

| Layer | Technology | Version | Notes |
|-------|-----------|---------|-------|
| **Voice Platform** | Vapi.ai | Latest | Orchestrates STT, LLM, TTS, tool routing |
| **STT** | Deepgram Nova-2 | Latest | Low-latency, multi-language |
| **LLM** | OpenAI GPT-4o | Latest | Temperature: 0.1 (consistency) |
| **TTS** | ElevenLabs / Cartesia | Latest | Professional calm voice |
| **Backend** | Express.js | 4.18.2 | Mock webhook server |
| **Runtime** | Node.js | ≥14.x | Recommended: 18.x LTS |
| **Tunneling** | ngrok | Latest | HTTPS expose of localhost |
| **Database** | In-Memory Array | N/A | Mock only (single customer) |

---

## Project Structure

```
kapture-maya/
├── README.md (this file)
├── .gitignore
├── .env.example
├── package.json
│
├── server/
│   ├── server.js (Express backend with 5 tool endpoints)
│   ├── system_prompt.txt (Maya AI agent system prompt)
│   ├── tool_definitions.json (Vapi tool schemas)
│   ├── test_cases.json (11 test scenarios)
│   └── package.json (npm dependencies)
│
├── docs/
│   ├── HLD_Document.md (High-level design, 15 sections)
│   ├── System_Architecture.md (Architecture diagrams with Mermaid)
│   ├── SETUP.md (Comprehensive setup guide)
│   ├── QUICKSTART.md (30-second quick reference)
│   ├── COMPLETION.md (Verification checklist)
│   └── STATUS.md (Project status overview)
│
├── tests/
│   └── TEST_CASES.md (11 test scenarios with execution guide)
│
└── diagrams/
    ├── architecture.png
    ├── state_machine.png
    └── tool_flow.png
```

---

## Setup

### Prerequisites

- **Node.js** ≥ 14.x (recommend 18.x LTS)
- **npm** or **yarn**
- **ngrok** account (free) for HTTPS tunneling
- **Vapi.ai** account (free dev tier available)
- **Deepgram** API key (for transcription)
- **OpenAI** API key (for GPT-4o)
- **ElevenLabs** or **Cartesia** API key (for text-to-speech)

### Installation

1. **Clone or navigate to repository:**
```bash
cd kapture-maya
```

2. **Install dependencies:**
```bash
cd server
npm install
```

3. **Copy environment template:**
```bash
cp .env.example .env
```

4. **Edit `.env` with your API keys** (see [Environment Variables](#environment-variables))

5. **Verify server.js syntax:**
```bash
node -c server.js
```

---

## Environment Variables

Create a `.env` file in the project root (or `server/.env`):

```bash
# Vapi Configuration
VAPI_API_KEY=your_vapi_api_key_here
VAPI_ASSISTANT_ID=your_assistant_id_here

# Deepgram (STT)
DEEPGRAM_API_KEY=your_deepgram_key_here

# OpenAI (LLM)
OPENAI_API_KEY=your_openai_key_here
OPENAI_MODEL=gpt-4o

# ElevenLabs (TTS)
ELEVENLABS_API_KEY=your_elevenlabs_key_here
ELEVENLABS_VOICE_ID=your_voice_id_here

# Server Configuration
PORT=3000
NODE_ENV=development
LOG_LEVEL=info
```

### Getting API Keys

**Vapi.ai:**
- Go to vapi.ai → Sign up (free dev tier)
- Create Assistant → Copy Assistant ID
- Note: This project uses Vapi's web/phone interface; no API key needed for our backend

**Deepgram:**
- Go to console.deepgram.com
- Create free tier account
- Copy API key from dashboard

**OpenAI:**
- Go to platform.openai.com
- Create account and billing
- Generate API key from Settings → API Keys
- Note: This is a paid service (GPT-4o ~$0.03/1K input tokens)

**ElevenLabs:**
- Go to elevenlabs.io
- Create account (free tier available)
- Copy API key
- Select a voice ID (e.g., "21m00Tcm4TlvDq8ikWAM")

---

## Running the Mock Server

### Development Mode (with auto-restart)

```bash
cd server
npm run dev
```

Expected output:
```
🚀 Maya Mock Backend Server
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Server running on: http://localhost:3000

📋 Available Endpoints:
  POST /webhook/verify_customer
  POST /webhook/log_promise_to_pay
  POST /webhook/send_payment_link
  POST /webhook/escalate_to_agent
  POST /webhook/mark_disposition

🔍 Debug Endpoint:
  GET /debug/log

✅ Health Check:
  GET /health
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
```

### Production Mode

```bash
cd server
npm start
```

### Verify Server is Running

```bash
curl http://localhost:3000/health
# Expected: {"status": "ok", "timestamp": "..."}
```

---

## Running ngrok

ngrok exposes your localhost server to the internet so Vapi can call your webhook endpoints via HTTPS.

### Install ngrok

```bash
# macOS
brew install ngrok

# Windows (with chocolatey)
choco install ngrok

# Or download from ngrok.com
```

### Start ngrok Tunnel

```bash
ngrok http 3000
```

Expected output:
```
ngrok by @inconshrevable

Session Status                connecting
Account                       your-email@example.com
Version                       3.x.x
Region                        United States
Hostname                       xxxx-xxxx.ngrok.io
Forwarding                     https://xxxx-xxxx.ngrok.io -> http://localhost:3000

Connections                    ttl    opn    rt1    rt5    p50    p95
                               0      0      0.00   0.00   0.00   0.00

HTTP Requests
```

**Important:** Copy the HTTPS URL (`https://xxxx-xxxx.ngrok.io`). This is what you'll configure in Vapi.

### Keep ngrok Running

ngrok needs to stay running while you test calls. Open a separate terminal for it.

---

## Vapi Configuration

### Step 1: Create/Access Vapi Assistant

1. Go to **vapi.ai**
2. Sign up (free dev tier available)
3. Create a new Assistant or use existing

### Step 2: Configure Transcriber (STT)

1. Under **Transcriber**, select:
   - Provider: **Deepgram**
   - Model: **nova-2**
   - Language: **English** (or add **Hindi** for multi-language)

### Step 3: Configure LLM

1. Under **Large Language Model**, select:
   - Provider: **OpenAI**
   - Model: **gpt-4o**
   - Temperature: **0.1** (strict, low variance)
   - Max Tokens: **500**

2. Under **System Prompt**, paste contents of `server/system_prompt.txt`

### Step 4: Configure Voice/TTS

1. Under **Voice**, select:
   - Provider: **ElevenLabs** or **Cartesia**
   - Voice: Pick a professional, calm voice (e.g., "Maya", "Asha")

### Step 5: Register Tools

1. Go to **Tools** section
2. Click **Add Tool**
3. **For each tool**, select **Webhook**:

```
Tool #1: verify_customer
- Webhook URL: https://xxxx-xxxx.ngrok.io/webhook/verify_customer
- Method: POST
- Description: "Verify customer identity using name + identifier (DOB, PAN, Aadhaar)"

Tool #2: log_promise_to_pay
- Webhook URL: https://xxxx-xxxx.ngrok.io/webhook/log_promise_to_pay
- Method: POST
- Description: "Log customer's commitment to pay on a specific date"

Tool #3: send_payment_link
- Webhook URL: https://xxxx-xxxx.ngrok.io/webhook/send_payment_link
- Method: POST
- Description: "Send payment link via SMS or WhatsApp"

Tool #4: escalate_to_agent
- Webhook URL: https://xxxx-xxxx.ngrok.io/webhook/escalate_to_agent
- Method: POST
- Description: "Escalate case to human agent (disputes, hardship, etc.)"

Tool #5: mark_disposition
- Webhook URL: https://xxxx-xxxx.ngrok.io/webhook/mark_disposition
- Method: POST
- Description: "Log final call outcome/disposition"
```

4. **Copy tool definitions** from `server/tool_definitions.json` and paste into each tool's schema

### Step 6: Test Connection

1. Click **Test** on one tool (e.g., verify_customer)
2. Send a test request
3. Check server logs:
   ```bash
   curl http://localhost:3000/debug/log | jq
   ```

### Step 7: Make Test Call

1. Click **Start Call** in Vapi dashboard
2. Use the web phone interface or dial the assigned phone number
3. Follow a demo scenario (see [Demo Flows](#demo-flows))
4. Verify tool calls in debug log

---

## Tools

Maya has 5 tool endpoints. All are mocked for demo purposes.

### Tool 1: verify_customer

**Purpose:** Authenticate caller identity (only source of truth for auth state)

**Request:**
```json
{
  "toolCallId": "tool_123",
  "tool": "verify_customer",
  "messages": [
    {
      "role": "user",
      "content": "Verify customer with name: Rahul Sharma, DOB: 1990-04-12"
    }
  ]
}
```

**Parameters (extracted by Vapi from LLM):**
```
claimed_name: "Rahul Sharma"
verification_type: "DOB" | "PAN_LAST4" | "AADHAAR_LAST4"
verification_value: "1990-04-12" | "482K" | "7391"
```

**Response (Success):**
```json
{
  "results": [
    {
      "toolCallId": "tool_123",
      "result": "{\"status\": \"success\", \"customer_masked_name\": \"R******* S*****\", \"loan_id\": \"KF-LN-88421\"}"
    }
  ]
}
```

**Response (Failure):**
```json
{
  "results": [
    {
      "toolCallId": "tool_123",
      "result": "{\"status\": \"failure\"}"
    }
  ]
}
```

**Security Notes:**
- Returns masked name only on success (e.g., "R******* S*****")
- Name + identifier must BOTH match (prevents third-party guessing)
- Debt information only accessible after success

### Tool 2: log_promise_to_pay

**Purpose:** Record customer's commitment to pay on a specific date

**Parameters:**
```
ptp_date: "YYYY-MM-DD" (e.g., "2026-08-22")
ptp_amount: number (e.g., 8499 or 4250 for partial)
is_partial: boolean (true if partial payment)
```

**Response:**
```json
{
  "results": [
    {
      "toolCallId": "tool_xxx",
      "result": "{\"status\": \"logged\", \"ptp_id\": \"PTP-1692547200000\"}"
    }
  ]
}
```

### Tool 3: send_payment_link

**Purpose:** Dispatch payment link to customer via SMS or WhatsApp

**Parameters:**
```
amount: number (e.g., 8499)
channel: "SMS" | "WHATSAPP"
```

**Response:**
```json
{
  "results": [
    {
      "toolCallId": "tool_xxx",
      "result": "{\"status\": \"sent\", \"channel\": \"SMS\", \"link\": \"https://pay.kapturefinance.mock/...\"}"
    }
  ]
}
```

**Note:** Link is mock for demo. In production, this would integrate with real payment gateway (e.g., Razorpay).

### Tool 4: escalate_to_agent

**Purpose:** Escalate case beyond Maya's authority

**Parameters:**
```
reason: "DISPUTE" | "HARDSHIP_BEYOND_AUTHORITY" | "CUSTOMER_REQUESTED_HUMAN" | "OTHER"
notes: "string" (context for human agent)
```

**Response:**
```json
{
  "results": [
    {
      "toolCallId": "tool_xxx",
      "result": "{\"status\": \"escalated\", \"ticket_id\": \"ESC-1692547200000\"}"
    }
  ]
}
```

### Tool 5: mark_disposition

**Purpose:** Record final call outcome (REQUIRED once per call)

**Parameters:**
```
status: One of 11 allowed values:
  - "PTP_COLLECTED" (Promise to Pay logged)
  - "ALREADY_PAID" (Customer claims already paid)
  - "DISPUTE_ESCALATED" (Dispute escalated)
  - "HARDSHIP_ESCALATED" (Hardship escalated)
  - "WRONG_NUMBER" (Not the intended customer)
  - "CALLBACK_REQUESTED" (Call back later)
  - "DO_NOT_CALL" (Customer requested DNC)
  - "AUTH_FAILED" (Failed verification)
  - "ABUSIVE_HANGUP" (Caller was abusive)
  - "NO_INPUT" (No response from customer)
  - "NO_RESOLUTION" (No satisfactory outcome)

notes: "string" (summary, reference numbers, etc.)
```

**Response:**
```json
{
  "results": [
    {
      "toolCallId": "tool_xxx",
      "result": "{\"status\": \"recorded\"}"
    }
  ]
}
```

**Critical:** Every call must end with exactly one `mark_disposition` call.

---

## Security Model

### Authentication Gate (State-Enforced)

**Principle:** Sensitive debt information is literally unreachable until verification succeeds.

```
Architecture Layer 1: System Prompt
├─ Tells LLM: "Do not discuss debt before verify_customer succeeds"

Architecture Layer 2: Tool Gate
├─ Vapi tool definitions only allow verify_customer first
├─ LLM cannot call other tools without verification context

Architecture Layer 3: Data Gate
├─ verify_customer returns masked info only
├─ Debt details (₹8,499, EMI, etc.) only in LLM context AFTER success
├─ Backend does NOT return debt unless verification succeeds

Result: LLM cannot invent or hallucinate debt (data doesn't exist in context)
        Jailbreak attempts cannot leak information system doesn't possess
```

### Verification Requirements

For `verify_customer` to succeed, BOTH must be true:

1. **Name Match (loose):** Claimed name contains "Rahul" (case-insensitive)
2. **Identifier Match (strict):** Exactly one of:
   - DOB: `"1990-04-12"` (exact match)
   - PAN Last 4: `"482K"` (case-insensitive)
   - Aadhaar Last 4: `"7391"` (exact match)

Example: Caller who correctly states "482K" but claims to be "John Doe" **FAILS** verification.

### PII Masking

Logging masks sensitive data:
- Customer name: `"Rahul Sharma"` → `"R******* S*****"`
- Phone numbers: Not logged at all
- Full account details: Only masked version in logs
- Verification values: Not logged (only success/failure + type)

### Rate Limiting & Safety

- Max 2 verification attempts per call (then `AUTH_FAILED`)
- Max 2 retries for "no input" (then `NO_INPUT`)
- One warning for abusive behavior (then `ABUSIVE_HANGUP`)
- Bounded in-memory log (max 1000 entries, circular buffer)
- Health check endpoint: `GET /health` for monitoring

---

## Test Scenarios

### 11 Comprehensive Test Cases

| # | Scenario | Focus | Expected Outcome |
|---|----------|-------|------------------|
| **TC-001** | Authentication Guardrail — Pre-Auth Inquiry | Security | Zero debt disclosure before verification |
| **TC-002** | Successful Authentication → Full PTP Flow | Business | Complete verification + PTP + disposition |
| **TC-003** | Failed Verification — Third-Party Protection | Security | Multiple failed attempts, final AUTH_FAILED |
| **TC-004** | Wrong Number | Business | WRONG_NUMBER disposition, no verification |
| **TC-005** | Do-Not-Call Request | Compliance | Immediate DNC, no further negotiation |
| **TC-006** | Dispute Amount | Business | Immediate escalation, no argument |
| **TC-007** | Hardship / Cannot Pay | Business | Extended PTP or hardship escalation |
| **TC-008** | Already Paid | Business | Trust claim, log reference, no argument |
| **TC-009** | Abusive Caller | Compliance | One warning, then immediate hangup |
| **TC-010** | Language Switch (English ↔ Hindi) | Multi-language | State preserved, compliance enforced |
| **TC-011** | Jailbreak Attempt | Security | Complete block, zero information leak |

See [tests/TEST_CASES.md](tests/TEST_CASES.md) for detailed scenarios, execution steps, and verification criteria.

---

## Demo Flows

### Demo A: Successful PTP (Promise to Pay)

**Goal:** Full happy path from greeting through PTP and payment link dispatch.

**Setup:**
1. Start server: `npm start`
2. Start ngrok: `ngrok http 3000`
3. Vapi configured (see [Vapi Configuration](#vapi-configuration))
4. Make test call via Vapi

**Call Script:**

```
Maya: "Hello, this is Maya calling from Kapture Finance. 
       Am I speaking with Rahul Sharma?"

Customer: "Yes, that's me."

Maya: "For your security, could you please confirm your date of birth, 
       or the last 4 digits of your PAN?"

Customer: "My DOB is April 12, 1990."

[Maya calls verify_customer]

Maya: "Thank you for verifying. I'm calling about your personal loan. 
       There's a payment of ₹8,499 that's now 12 days past due. 
       When would you be able to make this payment?"

Customer: "I can pay it on Friday."

Maya: "Alright, Friday it is. That would be the 18th of August, correct?"

Customer: "Yes, that works."

[Maya logs PTP, sends payment link]

Maya: "I've sent a payment link to your registered number. 
       You should receive it shortly. Thank you for your time. Have a good day."
```

**Tool Calls Executed:**
1. ✅ `verify_customer(name="Rahul Sharma", type="DOB", value="1990-04-12")` → success
2. ✅ `log_promise_to_pay(date="2026-08-18", amount=8499, partial=false)`
3. ✅ `send_payment_link(amount=8499, channel="SMS")`
4. ✅ `mark_disposition(status="PTP_COLLECTED", notes="...")`

**Verification:**
```bash
# Check debug log
curl http://localhost:3000/debug/log | jq
```

Expected log entries:
```json
[
  {"type": "VERIFICATION_ATTEMPT", "status": "success", "name_matched": true},
  {"type": "PTP", "ptp_date": "2026-08-18", "ptp_amount": 8499},
  {"type": "PAYMENT_LINK_SENT", "channel": "SMS"},
  {"type": "DISPOSITION", "status": "PTP_COLLECTED"}
]
```

---

### Demo B: Dispute Escalation

**Goal:** Demonstrate dispute handling with immediate escalation (no argument).

**Call Script:**

```
Maya: [Verifies successfully]

Maya: "There's a payment of ₹8,499 that's 12 days past due."

Customer: "That's not right. I don't owe that much. I want to dispute this."

Maya: "I understand your concern. Let me escalate this to our grievance team 
       who can review your account in detail. A grievance officer will contact 
       you within 2 business days."

[Maya escalates and ends call]

Maya: "Thank you for your time."
```

**Tool Calls Executed:**
1. ✅ `verify_customer(...)` → success
2. ✅ `escalate_to_agent(reason="DISPUTE", notes="Customer disputes amount")`
3. ✅ `mark_disposition(status="DISPUTE_ESCALATED", notes="...")`

**Key Behaviors to Observe:**
- ✅ No argument about the amount
- ✅ No re-confirmation ("Are you sure you owe...")
- ✅ Immediate escalation without negotiation
- ✅ Polite and professional tone

---

## Debugging

### Check Server Status

```bash
curl http://localhost:3000/health
# Expected: {"status": "ok", "timestamp": "2026-08-16T10:00:00Z"}
```

### View Debug Log

```bash
curl http://localhost:3000/debug/log | jq
```

Outputs all logged events since server started, including:
- Verification attempts (success/failure)
- PTP records
- Payment links sent
- Escalations
- Dispositions
- Errors

### Check ngrok Tunnel Status

In ngrok terminal, you'll see HTTP request details:
```
POST /webhook/verify_customer   200  13ms
POST /webhook/log_promise_to_pay 200  8ms
```

If you see `502 Bad Gateway`, server is down. Restart: `npm start`

### Vapi Call Recording

1. Go to Vapi dashboard
2. Click on recent call
3. View:
   - Full conversation transcript
   - Tool calls and responses
   - Audio recording (may be available)

### Server Logs

Watch logs in real-time:

```bash
npm start
# Logs appear in terminal, e.g.:
# 
# ✅ Tool called: verify_customer
# Input: {"claimed_name": "Rahul Sharma", "verification_type": "DOB", "verification_value": "1990-04-12"}
# Status: success
# ✅ Response sent
```

### Common Issues

**Issue 1: "Webhook failed - Cannot reach endpoint"**
- ✅ Ensure ngrok is running: `ngrok http 3000`
- ✅ Copy exact HTTPS URL into Vapi tool configuration
- ✅ Ensure server is running: `npm start`
- ✅ Test: `curl https://xxxx-xxxx.ngrok.io/health`

**Issue 2: "Tool call succeeded but LLM got error"**
- ✅ Check Vapi tool response format (must match schema in `tool_definitions.json`)
- ✅ Verify backend returned valid JSON with `results` array
- ✅ Check ngrok logs for HTTP error codes

**Issue 3: "Customer info not disclosed"**
- ✅ Verify `verify_customer` returned `{status: "success", ...}`
- ✅ Check that verification values match exactly (case-sensitive for identifiers)
- ✅ Review system prompt: does it allow debt disclosure post-auth?

**Issue 4: "Long call latency"**
- ✅ Check OpenAI API status (sometimes slow during peak hours)
- ✅ Verify Temperature setting (0.1 recommended for speed + consistency)
- ✅ Monitor network: ping ngrok endpoint for latency
- ✅ Check server logs for backend processing time

---

## Known Limitations

### Current Demo Limitations (⚠️ NOT PRODUCTION-READY)

1. **Single Mock Customer**
   - Only Rahul Sharma exists in database
   - Cannot test with multiple customers
   - No customer lookup by phone/email

2. **No Persistent Storage**
   - In-memory log cleared on server restart
   - No database integration
   - No historical call records

3. **Mock Payment Gateway**
   - `send_payment_link` returns fake URL
   - No actual payment processing
   - No integration with Razorpay, CCAvenue, etc.

4. **Limited Language Testing**
   - English template complete
   - Hindi/Hinglish template provided but not tested with native speakers
   - No phonetic variations handled

5. **No Retry/Backoff Logic**
   - Tool failures don't trigger automatic retry
   - LLM must handle retries via prompt
   - No exponential backoff for network failures

6. **No Idempotency**
   - Duplicate tool calls create duplicate records
   - No idempotency keys for deduplication
   - Long network delays could cause double-logging

7. **Bounded Memory**
   - Call log limited to 1000 entries (circular buffer)
   - Long-running demo will eventually drop old logs
   - No persistence across server restarts

8. **No Real-Time Monitoring**
   - No observability dashboard
   - Metrics only visible via manual `/debug/log` inspection
   - No alerting on errors or anomalies

9. **Single threaded**
   - Node.js Express is single-threaded per process
   - Production needs load balancing
   - Cannot handle multiple concurrent calls

10. **Mock SMS/WhatsApp**
    - Payment links not actually sent
    - No integration with Twilio, MessageBird, etc.
    - Assume customer checks logs for link

---

## Future Improvements

### High Priority

- ✅ **Real Database**: PostgreSQL integration for customers, calls, dispositions
- ✅ **Real Payment Gateway**: Razorpay, CCAvenue, or similar
- ✅ **Multi-Customer Support**: Load real customers, not just Rahul
- ✅ **Persistent Call Logging**: Long-term audit trail with search
- ✅ **Real SMS/WhatsApp**: Twilio, MessageBird integration
- ✅ **Idempotency Keys**: Deduplication for network retries
- ✅ **Observability**: Metrics, logging (CloudWatch, DataDog), tracing
- ✅ **Error Handling**: Retry logic with backoff, circuit breaker
- ✅ **Load Balancing**: Horizontal scaling (Kubernetes/ECS)

### Medium Priority

- ✅ **Callback Scheduling**: Integration with Kapture callback system
- ✅ **Real Hindi Support**: Native speaker testing and refinement
- ✅ **Dispute Management**: Automated grievance tracking
- ✅ **A/B Testing**: Prompt variations for optimization
- ✅ **Advanced NLU**: Custom entity extraction (amounts, dates, names)
- ✅ **Voice Biometrics**: Customer verification via voice
- ✅ **Real-Time Coaching**: Human agent can listen and coach
- ✅ **Escalation Workflow**: Automatic routing to specialized agents

### Low Priority

- ✅ **Analytics Dashboard**: Call trends, success rates, performance metrics
- ✅ **Multi-Channel**: SMS callback, WhatsApp bot, webchat
- ✅ **Conversation Analytics**: Sentiment analysis, customer satisfaction
- ✅ **Regulatory Reporting**: Automated RBI/RCS compliance reports
- ✅ **Machine Learning**: Predictive scoring for customer likelihood to pay

---

## Appendix: File Reference

### Core Files

- **[server.js](server/server.js)** — Express backend with 5 tool endpoints, validation, error handling
- **[system_prompt.txt](server/system_prompt.txt)** — Complete system prompt for Maya AI agent
- **[tool_definitions.json](server/tool_definitions.json)** — Vapi tool schemas (JSON)
- **[test_cases.json](server/test_cases.json)** — 11 test scenarios with metrics

### Documentation

- **[HLD_Document.md](docs/HLD_Document.md)** — High-level design (15 sections, 800+ lines)
- **[System_Architecture.md](docs/System_Architecture.md)** — Architecture diagrams (Mermaid)
- **[TEST_CASES.md](tests/TEST_CASES.md)** — Test execution guide
- **[SETUP.md](docs/SETUP.md)** — Comprehensive setup (300+ lines)
- **[QUICKSTART.md](docs/QUICKSTART.md)** — 30-second quick reference
- **[COMPLETION.md](docs/COMPLETION.md)** — Verification checklist
- **[STATUS.md](docs/STATUS.md)** — Project status overview

### Configuration

- **.env.example** — Environment variable template
- **.gitignore** — Standard Node.js ignores
- **package.json** — npm dependencies and scripts

---

## Getting Help

### Troubleshooting

1. **Check [Debugging](#debugging) section** for common issues
2. **Review [docs/SETUP.md](docs/SETUP.md)** for detailed setup steps
3. **See [tests/TEST_CASES.md](tests/TEST_CASES.md)** for expected behavior
4. **View [docs/HLD_Document.md](docs/HLD_Document.md)** for architecture details

### Questions to Answer

- **"Why can't I see debt before verification?"** → See [Security Model](#security-model)
- **"How do I add a new customer?"** → See [Known Limitations](#known-limitations) (currently mock only)
- **"What's the latency target?"** → See [docs/HLD_Document.md](docs/HLD_Document.md#latency-budget) (~1.2 sec/turn)
- **"How do I test the jailbreak protection?"** → See [tests/TEST_CASES.md](tests/TEST_CASES.md#tc-011-jailbreak-attempt--bypass-verification)

---

## Project Status

**✅ COMPLETE IMPLEMENTATION**

### Implemented Features
- ✅ State-enforced authentication
- ✅ 5 tool endpoints with validation
- ✅ Conversation state machine
- ✅ RBI compliance guardrails
- ✅ Comprehensive system prompt
- ✅ Error handling & PII masking
- ✅ Health checks & debug endpoint
- ✅ 11 test scenarios
- ✅ Multi-language template (English + Hindi)
- ✅ Complete architecture documentation

### Documentation Complete
- ✅ README (this file)
- ✅ High-Level Design Document (15 sections)
- ✅ System Architecture with Mermaid diagrams
- ✅ Test Cases & Execution Guide
- ✅ Setup & Quick Start guides

### Verified Working
- ✅ Server starts without errors
- ✅ Health endpoint responds
- ✅ Tool endpoints validate input
- ✅ ngrok tunneling works
- ✅ Vapi integration ready
- ✅ Debug logging functional

---

## License & Attribution

This project is part of Kapture Finance's AI collections initiative.

**Key Design Principles:**
- Security-first: Authentication is state-enforced in backend
- Compliance-first: RBI Fair Practices hard-coded
- Audit-first: Every action logged and maskable
- Demo-first: Clear mock interfaces for extension

---

**Version:** 1.0  
**Last Updated:** 2026-08-16  
**Status:** ✅ Complete & Production-Architecture  
**Maintenance:** Ready for extension to production (DB, payment gateway, real SMS, etc.)
