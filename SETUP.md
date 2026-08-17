# Kapture Maya Collections Voicebot - Setup Guide

## Quick Start

### Prerequisites
- Node.js (v14 or higher)
- npm
- ngrok (for HTTPS tunneling to Vapi)
- Vapi account with API access

### Installation & Running the Server

```bash
# Navigate to the server directory
cd server

# Install dependencies
npm install

# Start the mock webhook server
npm start
```

The server will listen on `http://localhost:3000`.

### Exposing to Vapi via ngrok

In a separate terminal:

```bash
ngrok http 3000
```

This will provide you with an HTTPS forwarding URL like `https://xxxx-xx-xxx-xxx-xx.ngrok.io`.

## Vapi Dashboard Configuration

1. **Create a Blank Assistant** in Vapi
2. **Transcriber Settings:**
   - Provider: Deepgram
   - Model: `nova-2`
   - Language: `en` (or set to multilingual for Hindi code-switch support)

3. **Model Settings:**
   - Provider: OpenAI
   - Model: `gpt-4o`
   - Temperature: `0.1` (low temperature for compliance consistency)

4. **Voice Settings:**
   - Provider: ElevenLabs or Cartesia
   - Choose a calm, professional voice (e.g., "Sarah")

5. **System Prompt:**
   - Copy the contents of `system_prompt.txt`
   - Set as the system prompt
   - Set the first message to the greeting line

6. **Tools Configuration:**
   - Import the tool definitions from `tool_definitions.json`
   - Replace `{{BASE_URL}}` with your ngrok HTTPS URL (e.g., `https://xxxx-xx-xxx-xxx-xx.ngrok.io`)

## Testing the Integration

### Manual Testing via curl

Test the `verify_customer` endpoint:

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

Expected response:
```json
{
  "results": [
    {
      "toolCallId": "local-test",
      "result": "{\"status\":\"success\",\"customer_masked_name\":\"R******* S*****\",\"loan_id\":\"KF-LN-88421\"}"
    }
  ]
}
```

### Viewing Call Logs

Access the debug endpoint to see all logged events:

```bash
curl http://localhost:3000/debug/log
```

## Demo Scenarios

Refer to `test_cases.json` for 11 comprehensive test scenarios covering:
- Happy path (full payment)
- Already paid
- Failed verification
- Do-not-call requests
- Dispute escalation
- Hardship cases
- Language switching (English/Hindi)
- Jailbreak attempts

## Key Design Decisions

1. **State-Enforced Authentication:** The `verify_customer` tool is the sole authority for verified status — the prompt alone cannot grant access to account details.

2. **Low Temperature (0.1):** Ensures consistent compliance behavior and predictable responses in sensitive flows.

3. **Mandatory Disposition Logging:** Every call must end with exactly one `mark_disposition` call to ensure complete audit trails.

4. **Waiver Cap (10%):** Hard-coded in the prompt to comply with RBI Fair Practices guidelines.

5. **Name + Identifier Match:** Verification requires both name and identifier match (not identifier alone) to prevent unauthorized access.

## Environment Variables

The server uses sensible defaults. No environment variables are required for basic operation.

- `PORT`: (default: 3000) — The port the server listens on

## Troubleshooting

### "Cannot find module 'express'"

Run `npm install` in the `server/` directory.

### Tool calls returning `{"status": "failure"}`

Check that:
- The `claimed_name` includes "Rahul" (case-insensitive) for a successful verification
- The verification value matches the test data:
  - DOB: `1990-04-12`
  - PAN Last 4: `482K`
  - Aadhaar Last 4: `7391`

### ngrok URL not working in Vapi

- Ensure ngrok is still running
- Verify the tunnel URL is correctly entered (without trailing slashes)
- Check that the webhook endpoint paths match tool names (e.g., `/webhook/verify_customer`)

## Production Deployment Considerations

- Replace mock database with real account lookup service
- Implement persistent call logging to a real datastore
- Add proper error handling and retry logic
- Use OAuth/token-based authentication for API endpoints
- Implement rate limiting and DDoS protection
- Add comprehensive audit logging for compliance
- Set up monitoring/alerting for webhook failures
- Use environment variables for sensitive configuration
- Implement proper HTTPS/TLS (ngrok provides this for dev)

## Support

For issues or questions, refer to:
- `README.md` — Project overview and design choices
- `system_prompt.txt` — Complete bot behavior specification
- `tool_definitions.json` — Tool schemas and descriptions
- `test_cases.json` — Scenario descriptions and expected outcomes
