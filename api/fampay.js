export default async function handler(req, res) {
  const API_BASE = "https://fampay-flame.vercel.app";
  const API_KEY = "fam_live_d82238ac65d24887b04bc0af2d40cded";

  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, x-api-key");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  // Helper with 6s timeout so button never hangs on "Checking Gateway Status..."
  async function fetchWithTimeout(url, options = {}, ms = 6000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ms);
    try {
      return await fetch(url, { ...options, signal: controller.signal });
    } finally {
      clearTimeout(timer);
    }
  }

  try {
    if (req.method === "POST") {
      const upstream = await fetchWithTimeout(`${API_BASE}/api/v1/fampay/create`, {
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

    if (req.method === "GET") {
      const orderId = String(req.query.orderId || "").trim();
      if (!orderId) {
        return res.status(400).json({ error: "missing_order_id" });
      }

      const headers = { "x-api-key": API_KEY };
      const attempts = [
        { method: "GET", url: `${API_BASE}/api/v1/fampay/status/${encodeURIComponent(orderId)}` },
        { method: "GET", url: `${API_BASE}/api/v1/fampay/status?order_id=${encodeURIComponent(orderId)}` },
        { method: "GET", url: `${API_BASE}/api/v1/fampay/order/${encodeURIComponent(orderId)}` },
        { method: "GET", url: `${API_BASE}/api/v1/fampay/orders/${encodeURIComponent(orderId)}` },
        { method: "GET", url: `${API_BASE}/api/v1/fampay/verify/${encodeURIComponent(orderId)}` },
        { method: "GET", url: `${API_BASE}/api/v1/orders/${encodeURIComponent(orderId)}` },
        {
          method: "POST",
          url: `${API_BASE}/api/v1/fampay/status`,
          body: JSON.stringify({ order_id: orderId, orderId }),
        },
        {
          method: "POST",
          url: `${API_BASE}/api/v1/fampay/verify`,
          body: JSON.stringify({ order_id: orderId, orderId }),
        },
      ];

      const debug = [];

      for (const item of attempts) {
        try {
          const upstream = await fetchWithTimeout(item.url, {
            method: item.method,
            headers: item.body
              ? { ...headers, "Content-Type": "application/json" }
              : headers,
            body: item.body,
            cache: "no-store",
          }, 4000);

          const text = await upstream.text();
          let data = {};
          try {
            data = JSON.parse(text);
          } catch (_) {}

          debug.push({ url: item.url, status: upstream.status, preview: text.slice(0, 120) });

          if (upstream.ok && data && typeof data === "object") {
            const obj = data.data || data.order || data;
            const st = String(
              obj.status || obj.payment_status || obj.state || data.status || ""
            ).toUpperCase();
            const isPaid =
              obj.paid === true ||
              obj.is_paid === true ||
              data.paid === true ||
              ["PAID", "SUCCESS", "SUCCEEDED", "COMPLETED", "VERIFIED", "SETTLED"].includes(st);

            if (isPaid) {
              return res.status(200).json({ status: "PAID", paid: true, data: obj });
            }
          }
        } catch (err) {
          debug.push({ url: item.url, error: err.message });
        }
      }

      return res.status(200).json({ status: "PENDING", paid: false, debug });
    }

    return res.status(405).json({ error: "method_not_allowed" });
  } catch (err) {
    return res.status(500).json({ error: err.message || "proxy_error" });
  }
}
