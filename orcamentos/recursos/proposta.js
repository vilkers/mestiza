const byId = id => document.getElementById(id);
const encoder = new TextEncoder();
const decoder = new TextDecoder();
const fromBase64 = value => Uint8Array.from(atob(value), char => char.charCodeAt(0));
const form = byId("unlock");
const feedback = byId("feedback");
const submit = form.querySelector("button");
const passwordInput = byId("password");

async function openProposal(envelope, password) {
  const material = await crypto.subtle.importKey(
    "raw", encoder.encode(password), "PBKDF2", false, ["deriveKey"]
  );
  const key = await crypto.subtle.deriveKey({
    name: "PBKDF2", hash: "SHA-256", salt: fromBase64(envelope.salt), iterations: 600000
  }, material, { name: "AES-GCM", length: 256 }, false, ["decrypt"]);
  const bytes = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: fromBase64(envelope.iv) }, key, fromBase64(envelope.data)
  );
  return { proposal: JSON.parse(decoder.decode(bytes)), key };
}

async function setVideoSource(video, study, key) {
  const response = await fetch(study.file);
  if (!response.ok) throw new Error("Study unavailable");
  const bytes = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: fromBase64(study.iv) }, key, await response.arrayBuffer()
  );
  video.src = URL.createObjectURL(new Blob([bytes], { type: "video/mp4" }));
}

async function renderBanner(study, key) {
  const video = byId("banner-video");
  const toggle = byId("banner-toggle");
  video.poster = study.poster || "";
  video.muted = true;
  byId("banner").hidden = false;
  document.body.classList.add("has-banner");

  try {
    await setVideoSource(video, study, key);
  } catch {
    return;
  }

  const updateToggle = () => {
    toggle.textContent = video.paused ? "Reproduzir vídeo" : "Pausar vídeo";
  };
  video.addEventListener("play", updateToggle);
  video.addEventListener("pause", updateToggle);
  toggle.addEventListener("click", () => {
    if (video.paused) video.play().catch(updateToggle);
    else video.pause();
  });
  toggle.hidden = false;
  if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
    video.play().catch(updateToggle);
  }
}

function renderStudies(studies, key) {
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  for (const study of studies) {
    const figure = document.createElement("figure");
    const frame = document.createElement("div");
    frame.className = "study-frame";
    const gif = document.createElement("img");
    gif.alt = study.alt || study.title;
    const caption = document.createElement("figcaption");
    const title = document.createElement("span");
    title.textContent = study.title;
    if (study.file) {
      const video = document.createElement("video");
      video.controls = true;
      video.loop = true;
      video.playsInline = true;
      video.preload = "metadata";
      video.poster = study.poster || "";
      video.setAttribute("aria-label", study.alt || study.title);
      frame.append(video);
      caption.append(title);
      figure.append(frame, caption);
      byId("studies").append(figure);
      setVideoSource(video, study, key).catch(() => {
        const status = document.createElement("p");
        status.textContent = "Não foi possível carregar este estudo. Recarregue a página para tentar novamente.";
        status.setAttribute("role", "status");
        frame.replaceChildren(status);
      });
      continue;
    }

    const button = document.createElement("button");
    button.type = "button";

    function setPlaying(playing) {
      if (playing || study.poster) {
        gif.src = playing ? study.gif : study.poster;
        gif.hidden = false;
      } else {
        gif.hidden = true;
        gif.removeAttribute("src");
      }
      button.textContent = playing ? "Pausar estudo" : "Reproduzir estudo";
      button.setAttribute("aria-pressed", String(playing));
    }

    button.addEventListener("click", () => setPlaying(button.getAttribute("aria-pressed") !== "true"));
    setPlaying(!reduceMotion);
    frame.append(gif);
    caption.append(title, button);
    figure.append(frame, caption);
    byId("studies").append(figure);
  }
  byId("studies-section").hidden = studies.length === 0;
}

function renderProposal(proposal, key) {
  for (const field of ["client", "title", "description", "amount"]) {
    byId(field).textContent = proposal[field];
  }
  for (const item of proposal.details ?? []) {
    const row = document.createElement("div");
    const label = document.createElement("dt");
    const value = document.createElement("dd");
    label.textContent = item.label;
    if (item.email) {
      const link = document.createElement("a");
      link.href = "mailto:" + item.email;
      link.textContent = item.email;
      value.append(link);
    } else {
      value.textContent = item.value;
    }
    row.append(label, value);
    byId("details").append(row);
  }
  byId("details").hidden = !proposal.details?.length;
  for (const item of proposal.scope) {
    const row = document.createElement("div");
    const title = document.createElement("dt");
    const description = document.createElement("dd");
    title.textContent = item.title;
    description.textContent = item.description;
    row.append(title, description);
    byId("scope").append(row);
  }
  for (const term of proposal.terms ?? []) {
    const line = document.createElement("p");
    line.textContent = term;
    byId("terms").append(line);
  }
  byId("terms").hidden = !proposal.terms?.length;
  const studies = proposal.studies ?? [];
  const banner = studies.find(study => study.placement === "banner" && study.file);
  if (banner) renderBanner(banner, key);
  renderStudies(studies.filter(study => study !== banner), key);
  document.title = `${proposal.client} · Proposta Mestiza`;
  byId("access").hidden = true;
  byId("proposal").hidden = false;
  byId("title").focus({ preventScroll: true });
}

form.addEventListener("submit", async event => {
  event.preventDefault();
  const password = passwordInput.value.trim();
  submit.disabled = true;
  feedback.textContent = "";
  passwordInput.removeAttribute("aria-invalid");
  try {
    const response = await fetch("proposta.json", { cache: "no-store" });
    if (!response.ok) throw new Error("Proposal unavailable");
    const envelope = await response.json();
    const { proposal, key } = await openProposal(envelope, password);
    passwordInput.value = "";
    renderProposal(proposal, key);
  } catch (error) {
    const incorrectPassword = error.name === "OperationError";
    feedback.textContent = incorrectPassword
      ? "Senha incorreta. Confira e tente novamente."
      : "Não foi possível carregar a proposta. Tente novamente.";
    if (incorrectPassword) passwordInput.setAttribute("aria-invalid", "true");
    passwordInput.focus();
  } finally {
    submit.disabled = false;
  }
});
