import React, { useCallback, useEffect, useState } from "react";
import { api } from "../api";
import { Brand, Icon, Spinner, ErrorBox } from "../components/UI";
import "../program.css";
import "../osee.css";

export default function ClassRoom({ sessionId, onExit }) {
  const [state, setState] = useState("loading"),
    [roomUrl, setRoomUrl] = useState(null),
    [error, setError] = useState(null);
  const join = useCallback(async () => {
    setState("loading");
    try {
      const r = await api(`/class-sessions/${sessionId}/join`, {
        method: "POST",
        body: {},
      });
      setRoomUrl(r.roomUrl);
      setState("ready");
    } catch (e) {
      setError(e);
      setState("error");
    }
  }, [sessionId]);
  useEffect(() => {
    join();
  }, [join]);
  return (
    <div className="class-shell">
      <header className="quiz-top">
        <Brand />
        <button className="btn secondary small" onClick={onExit}>
          <Icon name="back" size={16} /> Roadmap
        </button>
      </header>
      <div className="class-body">
        {state === "loading" && <Spinner label="Menyambungkan ke kelas…" />}
        {state === "error" && <ErrorBox error={error} retry={join} />}
        {state === "ready" && (
          <div className="class-frame-wrap">
            <iframe
              className="class-frame"
              src={roomUrl}
              title="Kelas live"
              allow="camera; microphone; fullscreen; display-capture; autoplay"
            />
            <div className="class-brand-mask" aria-hidden="true">
              <span className="class-brand-dot" />
              Sinau Class
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
