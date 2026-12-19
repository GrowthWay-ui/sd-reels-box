export default async function handler(req, res) {
  const API_BASE = "https://fampay-flame.vercel.app";
  const API_KEY = "fam_live_d82238ac65d24887b04bc0af2d40cded";

  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, x-api-key");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  try {
    // 1. Create Payment Order
    if (req.method === "POST") {
      const upstream = await fetch(`${API_BASE}/api/v1/create`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": API_KEY,
        },
        body: JSON.stringify(req.body || {}),
      });
      const data = await upstream.json().catch(() => ({}));
      return res.status(upstream.status).json(data);
    }

    // 2. Check Order Status (Exact Official Endpoint)
    if (req.method === "GET") {
      const orderId = String(req.query.orderId || "").trim();
      if (!orderId) {
        return res.status(400).json({ error: "missing_order_id" });
      }

      const upstream = await fetch(
        `${API_BASE}/api/v1/check?order_id=${encodeURIComponent(orderId)}`,
        {
          method: "GET",
          headers: { "x-api-key": API_KEY },
          cache: "no-store",
        }
      );

      const data = await upstream.json().catch(() => ({}));
      return res.status(upstream.status).json(data);
    }

    return res.status(405).json({ error: "method_not_allowed" });
  } catch (err) {
    return res.status(500).json({ error: err.message || "proxy_error" });
  }
}
