import { useEffect, useRef, useState } from "react";
import { api, getToken } from "./api";

/** Subscribes to /ws/monitor using a single-use short-lived ticket (OWASP A07: keeps JWT out of URLs).
 *  Reconnects with exponential backoff and sends a keep-alive ping every 25 s. */
export function useMonitorSocket(onDetection) {
  const [status, setStatus] = useState("connecting");
  const handler = useRef(onDetection);
  handler.current = onDetection;

  useEffect(() => {
    let ws;
    let ping;
    let retry;
    let attempts = 0;
    let closed = false;

    const scheduleRetry = () => {
      if (closed) return;
      setStatus("offline");
      retry = setTimeout(connect, Math.min(10000, 1000 * 2 ** attempts++));
    };

    const connect = async () => {
      if (closed || !getToken()) {
        setStatus("offline");
        return;
      }
      setStatus("connecting");
      let query;
      try {
        const res = await api("/api/monitor/ws-ticket", { method: "POST" });
        query = `ticket=${encodeURIComponent(res.ticket)}`;
      } catch {
        scheduleRetry();
        return;
      }
      if (closed) return;

      const proto = window.location.protocol === "https:" ? "wss" : "ws";
      ws = new WebSocket(`${proto}://${window.location.host}/ws/monitor?${query}`);
      ws.onopen = () => {
        attempts = 0;
        setStatus("live");
        ping = setInterval(() => ws.readyState === 1 && ws.send("ping"), 25000);
      };
      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          if (msg.type === "detection") handler.current(msg.data);
        } catch {
          /* ignore malformed frames */
        }
      };
      ws.onclose = () => {
        clearInterval(ping);
        scheduleRetry();
      };
    };

    connect();
    return () => {
      closed = true;
      clearInterval(ping);
      clearTimeout(retry);
      ws?.close();
    };
  }, []);

  return status;
}
