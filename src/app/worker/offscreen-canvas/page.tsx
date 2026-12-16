"use client";

import { useState, Activity } from "react";
import DraftEditor from "./DraftEditor";
import styles from "./page.module.css";

export default function HomePage() {
  const [activeTab, setActiveTab] = useState<"overview" | "editor">("overview");

  return (
    <main className={styles.container}>
      <div className={styles.tabBar}>
        <button
          className={`${styles.tabButton} ${
            activeTab === "overview" ? styles.activeTab : ""
          }`}
          onClick={() => setActiveTab("overview")}
        >
          Overview
        </button>
        <button
          className={`${styles.tabButton} ${
            activeTab === "editor" ? styles.activeTab : ""
          }`}
          onClick={() => setActiveTab("editor")}
        >
          Draft Editor (Preserved State)
        </button>
      </div>

      {/* Standard conditional rendering for simple static content */}
      {activeTab === "overview" && (
        <div className={styles.panel}>
          <h3>Overview Tab</h3>
          <p>
            Switch to the Draft Editor, type a message, and return here. The
            editor stays mounted offscreen with its state preserved and its
            background timer paused.
          </p>
        </div>
      )}

      {/* Offscreen rendering via React <Activity> */}
      <Activity mode={activeTab === "editor" ? "visible" : "hidden"}>
        <DraftEditor />
      </Activity>
    </main>
  );
}
