(() => {
  "use strict";

  const bookingDialog = document.querySelector("#booking-dialog");
  const accountDialog = document.querySelector("#account-dialog");
  const mobileMenuButton = document.querySelector(".menu-toggle");
  const primaryNavigation = document.querySelector("#primary-navigation");
  const bookingForm = document.querySelector("#booking-form");
  const accountTabs = document.querySelector(".account-tabs");
  const signedInState = document.querySelector("#signed-in-state");
  const signedInCopy = document.querySelector("#signed-in-copy");
  const ownerInboxAccess = document.querySelector("#owner-inbox-access");
  const accountTrigger = document.querySelector("#account-trigger");
  const bookingDetailsStage = document.querySelector("#booking-details-stage");
  const bookingSearchStage = document.querySelector("#booking-search-stage");
  const bookingCompleteStage = document.querySelector("#booking-complete-stage");
  const bookingTitle = document.querySelector("#booking-title");
  const bookingEyebrow = document.querySelector("#booking-eyebrow");
  const bookingIntro = document.querySelector("#booking-intro");
  const mapPinLayer = document.querySelector("#sample-map-pins");
  const selectedTechCard = document.querySelector("#selected-tech-card");
  const confirmBookingButton = document.querySelector("#confirm-booking");
  const bookingMapFeedback = document.querySelector("#booking-map-feedback");
  const coinAnimation = document.querySelector("#coin-animation");
  let accountMode = "login";
  let signedInUser = null;
  let selectedDemoTechnician = null;
  const bookingCopy = {
    eyebrow: "START A SERVICE ENQUIRY",
    title: "What can we help with?",
    intro: "Share a few details, then choose from sample local technicians and an illustrative price.",
  };

  function clearFormState(form) {
    form.querySelectorAll("[aria-invalid='true']").forEach((field) => field.removeAttribute("aria-invalid"));
    form.querySelectorAll("[data-error-for]").forEach((message) => { message.textContent = ""; });
    const feedback = form.querySelector("[data-form-feedback]");
    if (feedback) {
      feedback.textContent = "";
      feedback.removeAttribute("data-state");
    }
    const button = form.querySelector("button[type='submit']");
    if (button) {
      button.disabled = false;
      button.removeAttribute("aria-busy");
      if (button.dataset.originalMarkup) {
        button.innerHTML = button.dataset.originalMarkup;
        delete button.dataset.originalMarkup;
      }
    }
  }

  function closeMobileMenu() {
    if (!mobileMenuButton || !primaryNavigation) return;
    mobileMenuButton.setAttribute("aria-expanded", "false");
    mobileMenuButton.setAttribute("aria-label", "Open navigation");
    const menuIcon = mobileMenuButton.querySelector("use");
    if (menuIcon) menuIcon.setAttribute("href", "#i-menu");
    primaryNavigation.classList.remove("is-open");
  }

  function openDialog(dialog, focusSelector) {
    closeMobileMenu();
    if (!dialog || dialog.open) return;
    dialog.showModal();
    window.requestAnimationFrame(() => {
      const focusTarget = dialog.querySelector(focusSelector || "input, select, textarea, button");
      if (focusTarget) focusTarget.focus();
    });
  }

  function chooseAccountMode(mode, moveFocus) {
    const selectedMode = mode === "signup" ? "signup" : "login";
    accountMode = selectedMode;
    document.querySelectorAll("[data-account-tab]").forEach((tab) => {
      const selected = tab.dataset.accountTab === selectedMode;
      tab.setAttribute("aria-selected", String(selected));
      tab.tabIndex = selected ? 0 : -1;
    });
    document.querySelectorAll("[data-account-panel]").forEach((panel) => {
      panel.hidden = Boolean(signedInUser) || panel.dataset.accountPanel !== selectedMode;
    });
    if (accountTabs) accountTabs.hidden = Boolean(signedInUser);
    if (signedInState) signedInState.hidden = !signedInUser;
    if (moveFocus && !signedInUser) {
      const input = document.querySelector("[data-account-panel='" + selectedMode + "'] input");
      if (input) input.focus();
    }
  }

  function setSignedInUser(user) {
    signedInUser = user || null;
    if (accountTabs) accountTabs.hidden = Boolean(signedInUser);
    if (signedInState) signedInState.hidden = !signedInUser;
    document.querySelectorAll("[data-account-panel]").forEach((panel) => {
      panel.hidden = Boolean(signedInUser) || panel.dataset.accountPanel !== accountMode;
    });
    if (signedInCopy) {
      signedInCopy.textContent = signedInUser ? "Signed in as " + signedInUser.email + "." : "";
    }
    if (ownerInboxAccess) ownerInboxAccess.hidden = !signedInUser || signedInUser.role !== "owner";
    if (accountTrigger) accountTrigger.textContent = signedInUser ? "My account" : "Log in";
  }

  async function postJson(url, payload) {
    const response = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "Mendly couldn’t save that. Please try again.");
    return data;
  }

  function setBookingStage(stage) {
    bookingDetailsStage.hidden = stage !== "details";
    bookingSearchStage.hidden = stage !== "search";
    bookingCompleteStage.hidden = stage !== "complete";
  }

  function resetBookingFlow() {
    if (bookingForm) {
      bookingForm.reset();
      clearFormState(bookingForm);
    }
    selectedDemoTechnician = null;
    mapPinLayer.replaceChildren();
    selectedTechCard.hidden = true;
    bookingMapFeedback.textContent = "";
    bookingMapFeedback.removeAttribute("data-state");
    bookingTitle.textContent = bookingCopy.title;
    bookingEyebrow.textContent = bookingCopy.eyebrow;
    bookingIntro.textContent = bookingCopy.intro;
    document.querySelector("#booking-complete-eyebrow").textContent = "PLACING YOUR REQUEST";
    document.querySelector("#booking-complete-title").textContent = "A moment while we save it.";
    document.querySelector("#booking-result").textContent = "Your request is being added to the queue.";
    document.querySelector("#booking-email-info").textContent = "";
    coinAnimation.classList.remove("is-success");
    coinAnimation.classList.add("is-spinning");
    confirmBookingButton.disabled = true;
    confirmBookingButton.innerHTML = "Book now <svg class=\"icon\"><use href=\"#i-arrow\"/></svg>";
    setBookingStage("details");
  }

  function serviceTrade(service) {
    const trades = {
      "Electrical Repairs": "Electrician",
      Plumbing: "Plumber",
      Carpentry: "Carpenter",
      "Appliance Repairs": "Appliance technician",
      "Painting and Maintenance": "Painter",
      "General Home Repairs": "Home repair professional",
    };
    return trades[service] || "Home repair professional";
  }

  function createSampleTechnicians(service) {
    const mapPositions = [[23, 38], [71, 30], [46, 71], [80, 66], [34, 56], [61, 45]];
    const startPrices = {
      "Electrical Repairs": 449,
      Plumbing: 499,
      Carpentry: 599,
      "Appliance Repairs": 599,
      "Painting and Maintenance": 699,
      "General Home Repairs": 499,
    };
    const shuffled = mapPositions.slice().sort(() => Math.random() - .5);
    const candidates = shuffled.slice(0, 4).map((position, index) => ({
      name: "Sample technician " + String(index + 1).padStart(2, "0"),
      trade: serviceTrade(service),
      price: (startPrices[service] || 499) + Math.floor(Math.random() * 4) * 50,
      position,
      index: index + 1,
    }));

    mapPinLayer.replaceChildren();
    candidates.forEach((technician) => {
      const pin = document.createElement("button");
      pin.type = "button";
      pin.className = "map-pin";
      pin.style.left = technician.position[0] + "%";
      pin.style.top = technician.position[1] + "%";
      pin.setAttribute("aria-pressed", "false");
      pin.setAttribute("aria-label", technician.name + ", demo estimate ₹" + technician.price);
      pin.title = technician.name + " · ₹" + technician.price + " sample price";

      const dot = document.createElement("span");
      dot.className = "map-pin-dot";
      dot.setAttribute("aria-hidden", "true");
      const price = document.createElement("span");
      price.className = "map-pin-price";
      price.textContent = "₹" + technician.price;
      pin.append(dot, price);
      pin.addEventListener("click", () => selectSampleTechnician(technician, pin));
      mapPinLayer.append(pin);
    });
    return candidates;
  }

  function selectSampleTechnician(technician, selectedPin) {
    selectedDemoTechnician = technician;
    mapPinLayer.querySelectorAll(".map-pin").forEach((pin) => {
      const selected = pin === selectedPin;
      pin.classList.toggle("is-selected", selected);
      pin.setAttribute("aria-pressed", String(selected));
    });
    document.querySelector("#selected-tech-initials").textContent = String(technician.index).padStart(2, "0");
    document.querySelector("#selected-tech-name").textContent = technician.name;
    document.querySelector("#selected-tech-trade").textContent = technician.trade + " · sample profile";
    document.querySelector("#selected-tech-price").textContent = "₹" + technician.price;
    selectedTechCard.hidden = false;
    bookingMapFeedback.textContent = "";
    bookingMapFeedback.removeAttribute("data-state");
    confirmBookingButton.disabled = false;
    confirmBookingButton.innerHTML = "Book now · ₹" + technician.price + " <svg class=\"icon\"><use href=\"#i-arrow\"/></svg>";
  }

  function showTechnicianMap() {
    const service = bookingForm.elements.service.value;
    const area = bookingForm.elements.area.value.trim();
    document.querySelector("#sample-map-service").textContent = service;
    document.querySelector("#sample-map-area").textContent = area;
    document.querySelector("#sample-map").setAttribute("aria-label", "Sample technician pins for " + area + ". No live map data is connected.");
    createSampleTechnicians(service);
    selectedDemoTechnician = null;
    selectedTechCard.hidden = true;
    bookingMapFeedback.textContent = "";
    bookingMapFeedback.removeAttribute("data-state");
    confirmBookingButton.disabled = true;
    confirmBookingButton.innerHTML = "Book now <svg class=\"icon\"><use href=\"#i-arrow\"/></svg>";
    bookingEyebrow.textContent = "SAMPLE LOCAL PROS";
    bookingTitle.textContent = "Choose a technician.";
    bookingIntro.textContent = "A sample view for " + area + ". Pick a pin to see an illustrative price.";
    setBookingStage("search");
  }

  async function confirmSampleBooking() {
    if (!selectedDemoTechnician) return;
    const payload = Object.fromEntries(new FormData(bookingForm).entries());
    payload.technician = selectedDemoTechnician.name;
    payload.technicianTrade = selectedDemoTechnician.trade;
    payload.demoPrice = "₹" + selectedDemoTechnician.price;
    confirmBookingButton.disabled = true;
    confirmBookingButton.setAttribute("aria-busy", "true");
    bookingEyebrow.textContent = "PLACING YOUR REQUEST";
    bookingTitle.textContent = "Saving your booking.";
    bookingIntro.textContent = "Your selected sample technician and request are being added to the owner inbox.";
    document.querySelector("#booking-complete-title").textContent = "A moment while we save it.";
    document.querySelector("#booking-result").textContent = "Your request is being added to the queue.";
    document.querySelector("#booking-email-info").textContent = "";
    coinAnimation.classList.remove("is-success");
    coinAnimation.classList.add("is-spinning");
    setBookingStage("complete");

    try {
      const result = await postJson("/api/service-requests", payload);
      document.querySelector("#booking-complete-eyebrow").textContent = "REQUEST RECEIVED";
      document.querySelector("#booking-complete-title").textContent = "You’re in the queue.";
      document.querySelector("#booking-result").textContent = result.message;
      document.querySelector("#booking-email-info").textContent = result.emailSent
        ? "A request email was sent to kakulitiwari@gmail.com."
        : "The request is saved in the owner inbox. Email alerts to kakulitiwari@gmail.com start after Gmail is configured.";
      bookingTitle.textContent = "Request received.";
      bookingIntro.textContent = "Thanks for choosing Mendly.";
      coinAnimation.classList.remove("is-spinning");
      coinAnimation.classList.add("is-success");
    } catch (error) {
      setBookingStage("search");
      bookingTitle.textContent = "Choose a technician.";
      bookingIntro.textContent = "A sample view for " + bookingForm.elements.area.value.trim() + ". Pick a pin to see an illustrative price.";
      const message = error instanceof TypeError
        ? "Couldn’t reach the local server. Run node server.js from the Mendly folder and try again."
        : error.message;
      bookingMapFeedback.dataset.state = "error";
      bookingMapFeedback.textContent = message;
    } finally {
      confirmBookingButton.disabled = !selectedDemoTechnician;
      confirmBookingButton.removeAttribute("aria-busy");
    }
  }

  bookingForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (validateForm(bookingForm)) showTechnicianMap();
  });
  document.querySelector("#back-to-details").addEventListener("click", () => {
    bookingEyebrow.textContent = bookingCopy.eyebrow;
    bookingTitle.textContent = bookingCopy.title;
    bookingIntro.textContent = bookingCopy.intro;
    setBookingStage("details");
  });
  confirmBookingButton.addEventListener("click", confirmSampleBooking);

  document.querySelectorAll("[data-open='booking']").forEach((button) => {
    button.addEventListener("click", () => openDialog(bookingDialog));
  });

  document.querySelectorAll("[data-service]").forEach((button) => {
    button.addEventListener("click", () => {
      openDialog(bookingDialog);
      const serviceSelect = bookingForm.querySelector("select[name='service']");
      if (serviceSelect) serviceSelect.value = button.dataset.service;
    });
  });

  document.querySelectorAll("[data-open-account]").forEach((button) => {
    button.addEventListener("click", () => {
      chooseAccountMode(button.dataset.openAccount);
      openDialog(accountDialog, signedInUser ? "#signed-in-state button" : "[data-account-panel='" + button.dataset.openAccount + "'] input");
    });
  });

  document.querySelectorAll("[data-close]").forEach((button) => {
    button.addEventListener("click", () => button.closest("dialog").close());
  });

  document.querySelectorAll("dialog").forEach((dialog) => {
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) dialog.close();
    });
    dialog.addEventListener("close", () => {
      dialog.querySelectorAll(".local-form").forEach(clearFormState);
      if (dialog === bookingDialog) resetBookingFlow();
    });
  });

  if (mobileMenuButton && primaryNavigation) {
    mobileMenuButton.addEventListener("click", () => {
      const isOpen = mobileMenuButton.getAttribute("aria-expanded") === "true";
      mobileMenuButton.setAttribute("aria-expanded", String(!isOpen));
      mobileMenuButton.setAttribute("aria-label", isOpen ? "Open navigation" : "Close navigation");
      const menuIcon = mobileMenuButton.querySelector("use");
      if (menuIcon) menuIcon.setAttribute("href", isOpen ? "#i-menu" : "#i-close");
      primaryNavigation.classList.toggle("is-open", !isOpen);
    });
    primaryNavigation.querySelectorAll("a").forEach((link) => link.addEventListener("click", closeMobileMenu));
    document.addEventListener("click", (event) => {
      if (mobileMenuButton.getAttribute("aria-expanded") === "true" &&
          !primaryNavigation.contains(event.target) &&
          !mobileMenuButton.contains(event.target)) closeMobileMenu();
    });
  }

  document.querySelectorAll("[data-account-tab]").forEach((tab) => {
    tab.addEventListener("click", () => chooseAccountMode(tab.dataset.accountTab, true));
    tab.addEventListener("keydown", (event) => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      const nextMode = tab.dataset.accountTab === "login" ? "signup" : "login";
      chooseAccountMode(nextMode, true);
      document.querySelector("[data-account-tab='" + nextMode + "']").focus();
    });
  });

  document.querySelectorAll("[data-google-coming-soon]").forEach((button) => {
    button.addEventListener("click", () => {
      const panel = button.closest("[data-account-panel]");
      const status = panel.querySelector("[data-google-status]");
      status.textContent = "Google sign-in is coming soon.";
    });
  });

  document.querySelectorAll("[data-logout]").forEach((button) => {
    button.addEventListener("click", async () => {
      try {
        const response = await fetch("/api/auth/logout", {
          method: "POST",
          headers: { "content-type": "application/json", accept: "application/json" },
          body: "{}",
        });
        if (!response.ok) throw new Error();
        setSignedInUser(null);
        chooseAccountMode("login");
        const feedback = document.querySelector("#login-form [data-form-feedback]");
        if (feedback) {
          feedback.dataset.state = "success";
          feedback.textContent = "You’ve signed out.";
        }
      } catch {
        signedInCopy.textContent = "Could not reach the local account service. Please try again.";
      }
    });
  });

  function messageForField(field) {
    if (field.validity.valueMissing) return "Please fill out this field.";
    if (field.validity.typeMismatch && field.type === "email") return "Enter a valid email address.";
    if (field.validity.patternMismatch) return "Enter a valid phone number.";
    if (field.validity.tooShort) return "Use at least " + field.minLength + " characters.";
    if (field.validity.badInput) return "Enter a valid value.";
    return "Please check this field.";
  }

  function setFormFeedback(form, state, message) {
    const feedback = form.querySelector("[data-form-feedback]");
    if (!feedback) return;
    feedback.dataset.state = state;
    feedback.textContent = message;
  }

  function validateForm(form) {
    let firstInvalid = null;
    const fields = Array.from(form.querySelectorAll("input, select, textarea"));
    fields.forEach((field) => {
      field.removeAttribute("aria-invalid");
      const error = form.querySelector("[data-error-for='" + field.name + "']");
      if (error) error.textContent = "";
      if (!field.checkValidity()) {
        field.setAttribute("aria-invalid", "true");
        if (error) error.textContent = messageForField(field);
        if (!firstInvalid) firstInvalid = field;
      }
    });
    if (firstInvalid) {
      setFormFeedback(form, "error", "Please review the highlighted fields.");
      firstInvalid.focus();
      return false;
    }
    return true;
  }

  document.querySelectorAll(".local-form").forEach((form) => {
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (form.id === "booking-form") return;
      if (!validateForm(form)) return;

      const button = form.querySelector("button[type='submit']");
      if (!button) return;
      button.dataset.originalMarkup = button.innerHTML;
      button.disabled = true;
      button.setAttribute("aria-busy", "true");
      button.textContent = "Saving…";
      setFormFeedback(form, "loading", "Saving your details to Mendly…");
      const payload = Object.fromEntries(new FormData(form).entries());
      const endpoint = {
        "booking-form": "/api/service-requests",
        "technician-form": "/api/technicians",
        "contact-form": "/api/contact",
        "login-form": "/api/auth/login",
        "signup-form": "/api/auth/signup",
      }[form.id];
      try {
        if (!endpoint) throw new Error("This form isn’t connected yet.");
        const data = await postJson(endpoint, payload);
        if (form.id === "login-form" || form.id === "signup-form") {
          setSignedInUser(data.user);
        } else {
          setFormFeedback(form, "success", data.message || "Your details were saved to Mendly’s local owner inbox.");
        }
      } catch (error) {
        const message = error instanceof TypeError
          ? "Couldn’t reach the local server. Run node server.js from the Mendly folder and try again."
          : error.message;
        setFormFeedback(form, "error", message);
      } finally {
        button.disabled = false;
        button.removeAttribute("aria-busy");
        button.innerHTML = button.dataset.originalMarkup;
        delete button.dataset.originalMarkup;
      }
    });
  });

  fetch("/api/auth/me", { headers: { accept: "application/json" } })
    .then((response) => response.ok ? response.json() : null)
    .then((data) => { if (data && data.user) setSignedInUser(data.user); })
    .catch(() => {});

  const year = document.querySelector("#current-year");
  if (year) year.textContent = String(new Date().getFullYear());

  if ("IntersectionObserver" in window) {
    const pageLinks = Array.from(document.querySelectorAll(".section-nav a"));
    const observedSections = pageLinks
      .map((link) => document.querySelector(link.getAttribute("href")))
      .filter(Boolean);
    const observer = new IntersectionObserver((entries) => {
      const visible = entries
        .filter((entry) => entry.isIntersecting)
        .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
      if (!visible) return;
      pageLinks.forEach((link) => {
        const active = link.getAttribute("href") === "#" + visible.target.id;
        link.classList.toggle("is-current", active);
        if (active) link.setAttribute("aria-current", "location");
        else link.removeAttribute("aria-current");
      });
    }, { rootMargin: "-18% 0px -67% 0px", threshold: [0, .15, .35] });
    observedSections.forEach((section) => observer.observe(section));
  }
})();
