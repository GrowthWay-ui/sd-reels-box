export default async function handler(req, res) {
  const API_BASE = "https://fampay-flame.vercel.app";
  const API_KEY = "fam_live_d82238ac65d24887b04bc0af2d40cded";

  try {
    if (req.method === "POST") {
      const upstream = await fetch(`${API_BASE}/api/v1/fampay/create`, {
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

      // 1. Check API endpoints first
      const apiUrls = [
        `${API_BASE}/api/v1/fampay/status/${encodeURIComponent(orderId)}`,
        `${API_BASE}/api/v1/fampay/status?order_id=${encodeURIComponent(orderId)}`,
        `${API_BASE}/api/v1/fampay/orders/${encodeURIComponent(orderId)}`,
        `${API_BASE}/api/v1/fampay/order/${encodeURIComponent(orderId)}`,
        `${API_BASE}/api/v1/orders/${encodeURIComponent(orderId)}`,
      ];

      for (const url of apiUrls) {
        try {
          const upstream = await fetch(url, {
            headers: { "x-api-key": API_KEY },
            cache: "no-store",
          });
          if (upstream.ok) {
            const data = await upstream.json().catch(() => ({}));
            const obj = data.data || data.order || data;
            const st = String(obj.status || data.status || "").toUpperCase();
            if (st === "PAID" || st === "SUCCESS" || st === "COMPLETED" || obj.paid === true || data.paid === true) {
              return res.status(200).json({ status: "PAID", paid: true, data: obj });
            }
          }
        } catch (_) {}
      }

      // 2. Directly check the hosted checkout page (/pay/ord_...) for "Payment Verified!"
      try {
        const pageRes = await fetch(`${API_BASE}/pay/${encodeURIComponent(orderId)}`, {
          cache: "no-store",
        });
        if (pageRes.ok) {
          const html = await pageRes.text();
          if (/Payment Verified/i.test(html) || /"status"\s*:\s*"PAID"/i.test(html)) {
            return res.status(200).json({ status: "PAID", paid: true, orderId });
          }
        }
      } catch (_) {}

      return res.status(200).json({ status: "PENDING", paid: false });
    }

    return res.status(405).json({ error: "method_not_allowed" });
  } catch (err) {
    return res.status(500).json({ error: err.message || "proxy_error" });
  }
}
