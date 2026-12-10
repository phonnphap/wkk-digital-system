const url = process.env.TEAMS_LEAVE_WEBHOOK_URL;
const text = process.argv[2] ?? "Test 1: Pending";
const body = { messages: [{ key: "test:2", recipient: "admin@khienkhet.ac.th", notify: true, notifyText: "Test notification",
  card: { type: "AdaptiveCard", version: "1.4", body: [{ type: "TextBlock", text, size: "Large", weight: "Bolder" }] } }] };
const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
console.log("Status:", r.status, await r.text());