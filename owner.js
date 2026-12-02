(() => {
  "use strict";

  const loginCard = document.querySelector("#owner-login-card");
  const dashboard = document.querySelector("#owner-dashboard");
  const loginForm = document.querySelector("#owner-login-form");
  const loginFeedback = document.querySelector("#owner-login-feedback");
  const inboxList = document.querySelector("#owner-inbox-list");
  const inboxFeedback = document.querySelector("#inbox-feedback");

  function setFeedback(element, message, state) {
    element.textContent = message;
    element.dataset.state = state || "";
  }

  function escapeText(value) {
    return typeof value === "string" ? value : "";
  }

  async function requestJson(url, options) {
    const response = await fetch(url, options || { headers: { accept: "application/json" } });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "The request could not be completed.");
    return data;
  }

  function showDashboard() {
    loginCard.hidden = true;
    dashboard.hidden = false;
    loadInbox();
  }

  function formatDate(isoDate) {
    return new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(isoDate));
  }

  function addDetail(card, label, value) {
    if (!value) return;
    const row = document.createElement("div");
    row.className = "inbox-detail";
    const key = document.createElement("span");
    key.textContent = label;
    const content = document.createElement("span");
    content.textContent = escapeText(value);
    row.append(key, content);
    card.append(row);
  }

  function renderInbox(items) {
    document.querySelector("#inbox-count").textContent = String(items.length);
    inboxList.replaceChildren();
    if (!items.length) {
      const empty = document.createElement("div");
      empty.className = "inbox-empty";
      const title = document.createElement("h2");
      title.textContent = "Your inbox is clear.";
      const copy = document.createElement("p");
      copy.textContent = "New service requests and enquiries will show up here.";
      empty.append(title, copy);
      inboxList.append(empty);
      return;
    }

    items.forEach((item) => {
      const card = document.createElement("article");
      card.className = "inbox-card" + (item.read ? " is-read" : "");
      const header = document.createElement("div");
      header.className = "inbox-card-header";
      const title = document.createElement("div");
      const kind = document.createElement("span");
      kind.className = "inbox-kind";
      kind.textContent = item.type;
      const name = document.createElement("h2");
      name.textContent = escapeText(item.name);
      title.append(kind, name);
      const status = document.createElement("span");
      status.className = "inbox-status" + (item.status === "Queued" ? " is-queued" : "");
      status.textContent = item.status || "New";
      header.append(title, status);

      const details = document.createElement("div");
      details.className = "inbox-details";
      addDetail(details, "Email", item.email);
      addDetail(details, "Phone", item.phone);
      addDetail(details, "Service", item.service || item.trade);
      addDetail(details, item.type === "Service request" ? "Area" : "Service area", item.area);
      addDetail(details, "Selected sample technician", item.technician);
      addDetail(details, "Illustrative price", item.demoPrice);
      card.append(header, details);

      if (item.message) {
        const message = document.createElement("p");
        message.className = "inbox-message";
        message.textContent = escapeText(item.message);
        card.append(message);
      }

      const footer = document.createElement("div");
      footer.className = "inbox-card-footer";
      const date = document.createElement("time");
      date.dateTime = item.createdAt;
      date.textContent = formatDate(item.createdAt);
      const delivery = document.createElement("span");
      delivery.className = "inbox-delivery" + (item.ownerEmailSent ? " is-sent" : "");
      delivery.textContent = item.ownerEmailSent ? "Email alert sent" : "Owner inbox only";
      footer.append(date);
      footer.append(delivery);
      if (!item.read) {
        const markRead = document.createElement("button");
        markRead.type = "button";
        markRead.className = "text-button";
        markRead.textContent = "Mark as read";
        markRead.addEventListener("click", () => markItemRead(item.id, markRead));
        footer.append(markRead);
      } else {
        const readLabel = document.createElement("span");
        readLabel.className = "read-label";
        readLabel.textContent = "Read";
        footer.append(readLabel);
      }
      card.append(footer);
      inboxList.append(card);
    });
  }

  async function loadInbox() {
    setFeedback(inboxFeedback, "Refreshing the owner inbox…", "loading");
    try {
      const data = await requestJson("/api/owner/inbox");
      renderInbox(data.items || []);
      setFeedback(inboxFeedback, "", "");
    } catch (error) {
      setFeedback(inboxFeedback, error.message, "error");
    }
  }

  async function markItemRead(id, button) {
    button.disabled = true;
    try {
      await requestJson("/api/owner/inbox/" + encodeURIComponent(id) + "/read", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: "{}",
      });
      await loadInbox();
    } catch (error) {
      button.disabled = false;
      setFeedback(inboxFeedback, error.message, "error");
    }
  }

  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const email = loginForm.elements.email.value.trim();
    const password = loginForm.elements.password.value;
    if (!email || !password) {
      setFeedback(loginFeedback, "Enter the demo email and password to continue.", "error");
      return;
    }
    const button = loginForm.querySelector("button[type='submit']");
    button.disabled = true;
    button.setAttribute("aria-busy", "true");
    setFeedback(loginFeedback, "Signing in…", "loading");
    try {
      const data = await requestJson("/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({ email, password }),
      });
      if (data.user.role !== "owner") throw new Error("This account does not have owner inbox access.");
      showDashboard();
    } catch (error) {
      setFeedback(loginFeedback, error.message, "error");
    } finally {
      button.disabled = false;
      button.removeAttribute("aria-busy");
    }
  });

  document.querySelector("#refresh-inbox").addEventListener("click", loadInbox);
  document.querySelector("#owner-logout").addEventListener("click", async () => {
    await requestJson("/api/auth/logout", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: "{}",
    });
    dashboard.hidden = true;
    loginCard.hidden = false;
    loginForm.reset();
    setFeedback(loginFeedback, "You’ve signed out.", "success");
  });

  requestJson("/api/auth/me").then((data) => {
    if (data.user.role === "owner") showDashboard();
  }).catch(() => {});

  window.setInterval(() => {
    if (!dashboard.hidden) loadInbox();
  }, 15000);
})();
