"use client";

import { useState } from "react";

type Status = "idle" | "sending" | "stored" | "error";

export default function ContactForm() {
  const [status, setStatus] = useState<Status>("idle");
  const [message, setMessage] = useState("");

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setStatus("sending");
    setMessage("");
    try {
      const response = await fetch("/api/_site/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: String(data.get("email") ?? ""),
          message: String(data.get("message") ?? ""),
          page_path: window.location.pathname,
        }),
      });
      const body = (await response.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (response.ok && body.ok) {
        setStatus("stored");
        setMessage("Thanks — your message was received and stored. We reply by email.");
        form.reset();
      } else {
        setStatus("error");
        setMessage(
          body.error === "rate_limited"
            ? "You have sent several messages already. Please try again tomorrow."
            : body.error === "invalid"
              ? "Please check your email address and message, then send again."
              : "The message could not be sent. Please try again in a moment.",
        );
      }
    } catch {
      setStatus("error");
      setMessage("The message could not be sent. Check your connection and try again.");
    }
  }

  return (
    <form className="ss-contact-form" data-shipsite-contact onSubmit={onSubmit}>
      <div className="ss-field">
        <label htmlFor="contact-email">Your email</label>
        <input
          id="contact-email"
          type="email"
          name="email"
          required
          maxLength={200}
          placeholder="you@example.com"
          autoComplete="email"
        />
      </div>
      <div className="ss-field">
        <label htmlFor="contact-message">Message</label>
        <textarea
          id="contact-message"
          name="message"
          required
          maxLength={5000}
          rows={6}
          placeholder="What is the message about?"
        />
      </div>
      <button
        type="submit"
        className="ss-button ss-button-primary"
        aria-busy={status === "sending"}
        disabled={status === "sending"}
      >
        {status === "sending" ? "Sending…" : "Send message"}
      </button>
      <p className="ss-contact-status" data-shipsite-status role="status" aria-live="polite" data-state={status}>
        {message}
      </p>
    </form>
  );
}
