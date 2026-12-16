"use client";

import { useState, useEffect } from "react";
import styles from "./page.module.css";

export default function DraftEditor() {
  const [text, setText] = useState("");
  const [secondsActive, setSecondsActive] = useState(0);

  // This effect pauses/cleans up automatically when Activity mode="hidden"
  useEffect(() => {
    const interval = setInterval(() => {
      setSecondsActive((prev) => prev + 1);
    }, 1000);

    return () => clearInterval(interval);
  }, []);

  return (
    <div className={styles.panel}>
      <h3>Offscreen Draft Editor</h3>
      <p>Active time on this tab: {secondsActive}s</p>
      <textarea
        className={styles.textarea}
        placeholder="Type something here, switch tabs, and come back. Your text stays intact..."
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
    </div>
  );
}
