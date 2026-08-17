# Quick Start Guide — Kapture Maya Collections Voicebot

## 30-Second Setup

```bash
cd server
npm install
npm start
```

The server is now running on `http://localhost:3000`.

---

## Expose to Vapi (in another terminal)

```bash
ngrok http 3000
```

Copy the HTTPS forwarding URL (e.g., `https://xxxx-xxx-xxx.ngrok.io`).

---

## Configure Vapi Dashboard

1. Go to [Vapi.ai](https://vapi.ai)
2. Create a new Assistant
3. Under **Tools**, import `server/tool_definitions.json`
4. **Find and replace:** `{{BASE_URL}}` → your ngrok URL
5. Paste `server/system_prompt.txt` as the system prompt
6. Set the first message to: `"Hello, this is Maya calling from Kapture Finance. Am I speaking with Mr. Rahul Sharma?"`
7. Save and test!

---

## Test a Single Tool Call (via curl)

```bash
curl -X POST http://localhost:3000/webhook/verify_customer \
  -H "Content-Type: application/json" \
  -d '{
    "name": "verify_customer",
    "arguments": {
      "claimed_name": "Rahul Sharma",
      "verification_type": "DOB",
      "verification_value": "1990-04-12"
    }
  }'
```

**Expected:** `{"status": "success", ...}`

---

## View Call Logs

```bash
curl http://localhost:3000/debug/log
```

---

## Test Scenarios

See `server/test_cases.json` for 11 complete test scenarios, including:
- ✅ Happy path (full payment)
- ❌ Failed verification (wrong number)
- 🛡️ Jailbreak attempt (verification bypass)
- 🌐 Language switch (English → Hindi)
- And more...

---

## Troubleshooting

| Issue | Solution |
|-------|----------|
| `Cannot find module 'express'` | Run `npm install` in the `server/` directory |
| `Tool returns "failure"` | Ensure claimed_name includes "Rahul" and verification value is correct (see `server.js` for test data) |
| ngrok URL not working | Make sure ngrok tunnel is still running and URL is pasted correctly without trailing `/` |

---

## Account Details (Mock Data)

- **Name:** Rahul Sharma
- **Phone:** +91XXXXXXXXXX
- **DOB:** 1990-04-12 ✓
- **PAN Last 4:** 482K ✓
- **Aadhaar Last 4:** 7391 ✓
- **Loan ID:** KF-LN-88421
- **Overdue Amount:** ₹8,499
- **Overdue Days:** 12

Use these values to successfully verify the customer.

---

For more details, see [SETUP.md](SETUP.md) or [README.md](README.md).
