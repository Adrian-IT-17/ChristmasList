/* ========================================================================
   PERSONALISE ME + FIREBASE CONFIG
   1. Replace the two names.
   2. Replace either passcode hash if needed (README shows how).
   3. Paste the Firebase web-app configuration into FIREBASE_CONFIG.
   ======================================================================== */
const APP_SETTINGS = {
  yourName: "Adrian",
  herName: "Elijah",
  // SHA-256 hashes only; the plain passcodes are never stored.
  passcodes: {
    you: "c23ad6f18412014673b2d04794ca038ef6767fe94afe408dffb775362fe07e68",
    her: "288aa2a8991efe00897f54273cb879b651ae3dd13a1861feafb21b0ef2a5ca19",
  },
  // Both identities use this same Firestore space. Keep it unchanged after launch.
  sharedSpaceId: "ae-christmas-7f3c91b2",
};

const FIREBASE_CONFIG = {
  apiKey: "AIzaSyD7gRcK16cu8NklttHFYan6DeHM7Ss-GJk",
  authDomain: "christmaslist-94456.firebaseapp.com",
  projectId: "christmaslist-94456",
  storageBucket: "christmaslist-94456.firebasestorage.app",
  messagingSenderId: "612990341898",
  appId: "1:612990341898:web:5d79e4dede0a695355a0f3",
};
/* =========================== END CONFIG ================================ */

const FIREBASE_VERSION = "11.1.0";
const CACHE_KEY = "christmas-wishlist-cache-v1";
const QUEUE_KEY = "christmas-wishlist-queue-v1";
const PERSON_KEY = "christmas-wishlist-person-v1";
const UNLOCKED_KEY = "christmas-wishlist-unlocked-v1";

const PEOPLE = [
  { id: "you", name: APP_SETTINGS.yourName },
  { id: "her", name: APP_SETTINGS.herName },
];

const state = {
  items: [],
  person: localStorage.getItem(PERSON_KEY),
  activeList: localStorage.getItem(PERSON_KEY) || "you",
  firebase: null,
  connecting: false,
  unsubscribe: null,
  syncPromise: null,
  noteOpened: false,
  roomId: APP_SETTINGS.sharedSpaceId,
};

const $ = (selector, root = document) => root.querySelector(selector);
const elements = {
  passcodeScreen: $("#passcode-screen"), app: $("#app"),
  passcodeForm: $("#passcode-form"), passcode: $("#passcode"), passcodeError: $("#passcode-error"),
  lists: $("#lists"), tabs: $("#mobile-tabs"), privateNote: $("#elijah-note"),
  openNote: $("#open-note"), noteContent: $("#note-content"),
  openSecondNote: $("#open-second-note"),
  itineraryDialog: $("#itinerary-dialog"),
  closeItinerary: $("#close-itinerary"),
  clearAllData: $("#clear-all-data"),
  sync: $("#sync-status"), syncText: $("#sync-text"),
  dialog: $("#item-dialog"), form: $("#item-form"), toast: $("#toast"),
};

function safeParse(value, fallback) {
  try { return JSON.parse(value) ?? fallback; } catch { return fallback; }
}

function escapeHtml(value = "") {
  return String(value).replace(/[&<>'"]/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" })[char]);
}

async function sha256(text) {
  if (globalThis.crypto?.subtle) {
    const bytes = new TextEncoder().encode(text);
    const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes);
    return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, "0")).join("");
  }
  // Some browsers do not expose SubtleCrypto to pages opened via file://.
  // This compact fallback keeps the gate functional when opened directly.
  const bytes = new TextEncoder().encode(text);
  const constants = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ];
  const hash = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
  const words = [];
  bytes.forEach((byte, index) => { words[index >> 2] = (words[index >> 2] || 0) | byte << (24 - (index % 4) * 8); });
  words[bytes.length >> 2] = (words[bytes.length >> 2] || 0) | 0x80 << (24 - (bytes.length % 4) * 8);
  words[(((bytes.length + 8) >> 6) + 1) * 16 - 1] = bytes.length * 8;
  const rotate = (value, amount) => (value >>> amount) | (value << (32 - amount));
  for (let offset = 0; offset < words.length; offset += 16) {
    const schedule = new Array(64);
    for (let i = 0; i < 64; i += 1) {
      if (i < 16) schedule[i] = words[offset + i] || 0;
      else {
        const x = schedule[i - 15], y = schedule[i - 2];
        const s0 = rotate(x, 7) ^ rotate(x, 18) ^ (x >>> 3);
        const s1 = rotate(y, 17) ^ rotate(y, 19) ^ (y >>> 10);
        schedule[i] = (schedule[i - 16] + s0 + schedule[i - 7] + s1) | 0;
      }
    }
    let [a, b, c, d, e, f, g, h] = hash;
    for (let i = 0; i < 64; i += 1) {
      const sum1 = rotate(e, 6) ^ rotate(e, 11) ^ rotate(e, 25);
      const choice = (e & f) ^ (~e & g);
      const temp1 = (h + sum1 + choice + constants[i] + schedule[i]) | 0;
      const sum0 = rotate(a, 2) ^ rotate(a, 13) ^ rotate(a, 22);
      const majority = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (sum0 + majority) | 0;
      h = g; g = f; f = e; e = (d + temp1) | 0; d = c; c = b; b = a; a = (temp1 + temp2) | 0;
    }
    [a, b, c, d, e, f, g, h].forEach((value, i) => { hash[i] = (hash[i] + value) | 0; });
  }
  return hash.map(value => (value >>> 0).toString(16).padStart(8, "0")).join("");
}

function cacheItems() { localStorage.setItem(CACHE_KEY, JSON.stringify(state.items)); }

function normalizeWish(item) {
  return {
    id: item.id,
    owner: item.owner,
    name: item.name,
    note: item.note || "",
    purchasedBy: item.purchasedBy || null,
    createdAt: Number(item.createdAt) || Date.now(),
    updatedAt: Number(item.updatedAt) || Date.now(),
  };
}

function loadInitialItems() {
  const cached = safeParse(localStorage.getItem(CACHE_KEY), null);
  if (Array.isArray(cached)) state.items = cached.filter(item => !item.sample).map(normalizeWish);
  // Remove any queued demo records created by an earlier version.
  setQueue(getQueue().filter(operation => operation.type === "delete" || !operation.item?.sample));
  cacheItems();
}

function setSync(kind, text) {
  elements.sync.className = `sync-status ${kind}`;
  elements.syncText.textContent = text;
  elements.sync.title = text;
}

function showToast(message) {
  elements.toast.textContent = message;
  elements.toast.classList.add("show");
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => elements.toast.classList.remove("show"), 2600);
}

function playSurpriseSound() {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return;
  const audioContext = new AudioContextClass();
  const now = audioContext.currentTime;
  const gain = audioContext.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.16, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.05);
  gain.connect(audioContext.destination);

  [880, 1318.51, 1760].forEach((frequency, index) => {
    const oscillator = audioContext.createOscillator();
    oscillator.type = "triangle";
    oscillator.frequency.value = frequency;
    oscillator.connect(gain);
    oscillator.start(now + index * 0.08);
    oscillator.stop(now + 1.05);
  });
  setTimeout(() => audioContext.close(), 1200);
}

const music = $("#christmas-music");
music.volume = 0.24;
const musicGestures = ["click", "touchend", "keydown"];
async function startMusic() {
  if (!music.paused) return;
  try {
    await music.play();
  } catch {
    // Autoplay can be blocked even on the passcode screen.
    for (const type of musicGestures) document.addEventListener(type, startMusic, true);
  }
}
music.addEventListener("playing", () => {
  for (const type of musicGestures) document.removeEventListener(type, startMusic, true);
});

// Retry when the tab returns from the background. Mobile browsers can
// suspend media while hidden, but the Surprise button is not required.
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) {
    startMusic();
    updateCountdown();
  }
});
window.addEventListener("pageshow", () => {
  startMusic();
  updateCountdown();
});

function personName(id) { return PEOPLE.find(person => person.id === id)?.name || "Someone"; }

function updateCountdown() {
  const now = new Date();
  let christmas = new Date(now.getFullYear(), 11, 25);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (today > christmas) christmas = new Date(now.getFullYear() + 1, 11, 25);
  const calendarDay = date => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  const days = (calendarDay(christmas) - calendarDay(today)) / 86400000;
  clearTimeout(updateCountdown.timer);
  updateCountdown.timer = setTimeout(updateCountdown, new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1) - now);
  $("#countdown").textContent = days === 0 ? "Christmas is here! Merry Christmas ♥" : `${days} ${days === 1 ? "sleep" : "sleeps"} until Christmas`;
}

function ownerItems(owner) {
  return state.items.filter(item => item.owner === owner).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}

function renderCard(item) {
  const isOwner = state.person === item.owner;
  const purchased = Boolean(item.purchasedBy);
  // Purchased state is deliberately omitted from every owner-facing branch below.
  return `
    <article class="wish-card ${!isOwner && purchased ? "purchased" : ""}" data-id="${escapeHtml(item.id)}">
      <h3 class="wish-title">${escapeHtml(item.name)}</h3>
      ${item.note ? `<p class="wish-note">${escapeHtml(item.note)}</p>` : ""}
      ${!isOwner && purchased ? `<div class="wish-meta"><span class="purchased-label">✓ You’ve got this one</span></div>` : ""}
      <div class="card-actions">
        ${isOwner ? `
          <button class="card-button edit-item" type="button">Edit</button>
          <button class="card-button danger delete-item" type="button">Delete</button>
        ` : `
          <button class="card-button ${purchased ? "unclaim" : "claim"} claim-item" type="button">
            ${purchased ? "Undo ‘I got this’" : "🎁 I got this!"}
          </button>
        `}
      </div>
    </article>`;
}

function render() {
  if (!state.person) return;
  elements.privateNote.hidden = state.person !== "her";
  elements.openNote.hidden = state.person !== "her" || state.noteOpened;
  elements.noteContent.hidden = state.person !== "her" || !state.noteOpened;
  elements.openNote.setAttribute("aria-expanded", String(state.noteOpened));
  elements.openSecondNote.hidden = state.person !== "her";
  elements.clearAllData.hidden = state.person !== "you";
  elements.tabs.innerHTML = PEOPLE.map(person => `<button class="tab-button ${state.activeList === person.id ? "active" : ""}" role="tab" aria-selected="${state.activeList === person.id}" data-owner="${person.id}">${escapeHtml(person.name)}</button>`).join("");
  elements.lists.innerHTML = PEOPLE.map(person => {
    const items = ownerItems(person.id);
    return `
      <section class="wishlist-column ${state.activeList === person.id ? "mobile-active" : ""}" data-owner="${person.id}" aria-labelledby="heading-${person.id}">
        <div class="list-heading">
          <div><h2 id="heading-${person.id}">${escapeHtml(person.name)}’s Wishlist</h2></div>
          ${person.id === state.person ? `<button class="button primary add-button" type="button" data-owner="${person.id}">＋ Add a wish</button>` : ""}
        </div>
        <div class="items">${items.length ? items.map(renderCard).join("") : `<div class="empty-state"><span>🎁</span>No wishes here yet.</div>`}</div>
      </section>`;
  }).join("");
}

function initialisePersonalText() {
  $("#footer-message").textContent = "Celebrating our 4th Christmas together";
  $("#current-person").textContent = state.person ? `I’m ${personName(state.person)}` : "Switch person";
  updateCountdown();
}

function choosePerson(id) {
  if (!PEOPLE.some(person => person.id === id)) return;
  if (state.person !== id) state.noteOpened = false;
  state.person = id;
  state.activeList = id;
  localStorage.setItem(PERSON_KEY, id);
  elements.app.hidden = false;
  initialisePersonalText();
  render();
  connectFirebase();
}

async function unlock(passcode) {
  const hash = await sha256(passcode);
  const identity = Object.entries(APP_SETTINGS.passcodes).find(([, savedHash]) => savedHash === hash)?.[0];
  if (!identity) return false;
  sessionStorage.setItem(UNLOCKED_KEY, "true");
  elements.passcodeScreen.hidden = true;
  choosePerson(identity);
  return true;
}

function openItemDialog(owner, item = null) {
  elements.form.reset();
  $("#item-id").value = item?.id || "";
  $("#item-owner").value = owner;
  $("#item-name").value = item?.name || "";
  $("#item-note").value = item?.note || "";
  $("#dialog-title").textContent = item ? "Edit this wish" : "Add a wish";
  elements.dialog.showModal();
  requestAnimationFrame(() => $("#item-name").focus());
}

function sparkleBurst(source) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const rect = source?.getBoundingClientRect() || { left: innerWidth / 2, top: innerHeight / 2, width: 0, height: 0 };
  for (let i = 0; i < 13; i += 1) {
    const spark = document.createElement("span");
    spark.className = "sparkle";
    spark.textContent = i % 3 ? "✦" : "★";
    spark.style.left = `${rect.left + rect.width / 2}px`;
    spark.style.top = `${rect.top + rect.height / 2}px`;
    spark.style.setProperty("--x", `${(Math.random() - .5) * 150}px`);
    spark.style.setProperty("--y", `${(Math.random() - .5) * 130}px`);
    $("#sparkles").append(spark);
    setTimeout(() => spark.remove(), 750);
  }
}

function makeId() { return globalThis.crypto?.randomUUID?.() || `wish-${Date.now()}-${Math.random().toString(16).slice(2)}`; }

function getQueue() { return safeParse(localStorage.getItem(QUEUE_KEY), []); }
function setQueue(queue) { localStorage.setItem(QUEUE_KEY, JSON.stringify(queue)); }

async function persistOperation(operation) {
  const queue = getQueue();
  queue.push(operation);
  setQueue(queue);
  cacheItems();
  if (state.firebase && navigator.onLine) await flushQueue();
  else setSync("offline", "Local storage active");
}

async function flushQueue() {
  if (!state.firebase || !navigator.onLine) return;
  if (state.syncPromise) return state.syncPromise;
  state.syncPromise = (async () => {
    if (!getQueue().length) { setSync("synced", "All wishes saved"); return; }
    setSync("syncing", "Saving wishes…");
    try {
      while (getQueue().length) {
        const operation = getQueue()[0];
        const ref = state.firebase.doc(state.firebase.db, "spaces", state.roomId, "items", operation.id);
        if (operation.type === "delete") await state.firebase.deleteDoc(ref);
        else await state.firebase.setDoc(ref, normalizeWish(operation.item));
        // Re-read so operations appended while this write was in flight survive.
        const latestQueue = getQueue();
        latestQueue.shift();
        setQueue(latestQueue);
      }
      setSync("synced", "All wishes saved");
    } catch (error) {
      console.warn("Wishlist sync paused:", error);
      setSync("offline", "Saved here — sync pending");
    }
  })().finally(() => { state.syncPromise = null; });
  return state.syncPromise;
}

function upsertItem(item) {
  const index = state.items.findIndex(existing => existing.id === item.id);
  if (index >= 0) state.items[index] = item;
  else state.items.push(item);
  render();
  persistOperation({ type: "set", id: item.id, item });
}

function removeItem(id) {
  state.items = state.items.filter(item => item.id !== id);
  render();
  persistOperation({ type: "delete", id });
}

function firebaseIsConfigured() {
  return ["apiKey", "projectId", "appId"].every(key => {
    const value = FIREBASE_CONFIG[key];
    return typeof value === "string" && value.length > 0 && !value.includes("PASTE_YOUR");
  });
}

async function connectFirebase() {
  if (state.firebase || state.connecting || !firebaseIsConfigured()) {
    if (!firebaseIsConfigured()) setSync("offline", "Shared sync needs setup");
    return;
  }
  state.connecting = true;
  setSync("syncing", "Connecting…");
  try {
    const [{ initializeApp, getApps }, firestore] = await Promise.all([
      import(`https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-app.js`),
      import(`https://www.gstatic.com/firebasejs/${FIREBASE_VERSION}/firebase-firestore.js`),
    ]);
    const app = getApps()[0] || initializeApp(FIREBASE_CONFIG);
    const db = firestore.getFirestore(app);
    try { await firestore.enableIndexedDbPersistence(db); } catch (error) { console.info("Firestore persistence unavailable; local cache is still active.", error.code); }
    const collectionRef = firestore.collection(db, "spaces", state.roomId, "items");
    const migrationKey = `christmas-cloud-migrated-${FIREBASE_CONFIG.projectId}-${state.roomId}`;
    // Each device uploads its pre-existing local wishes once, even when the
    // other device has already created the shared list. Preserve remote copies.
    if (!localStorage.getItem(migrationKey)) {
      const remoteSnapshot = await firestore.getDocsFromServer(collectionRef);
      const remoteIds = new Set(remoteSnapshot.docs.map(document => document.id));
      const queued = getQueue();
      const queuedIds = new Set(queued.map(operation => operation.id));
      state.items.forEach(item => {
        if (!queuedIds.has(item.id) && !remoteIds.has(item.id)) {
          queued.push({ type: "set", id: item.id, item });
        }
      });
      setQueue(queued);
      localStorage.setItem(migrationKey, "true");
    }
    state.firebase = { ...firestore, db };
    state.unsubscribe = firestore.onSnapshot(collectionRef, { includeMetadataChanges: true }, snapshot => {
      if (snapshot.metadata.fromCache && snapshot.empty && state.items.length) {
        setSync("syncing", "Checking for shared wishes…");
        return;
      }
      const oldDemoDocs = snapshot.docs.filter(docSnap => docSnap.data().sample);
      oldDemoDocs.forEach(docSnap => firestore.deleteDoc(docSnap.ref).catch(error => console.warn("Could not remove an old demo wish:", error)));
      const remoteItems = snapshot.docs.filter(docSnap => !docSnap.data().sample).map(docSnap => normalizeWish({ ...docSnap.data(), id: docSnap.id }));
      const merged = new Map(remoteItems.map(item => [item.id, item]));
      getQueue().forEach(operation => {
        if (operation.type === "delete") merged.delete(operation.id);
        else merged.set(operation.id, normalizeWish(operation.item));
      });
      state.items = [...merged.values()];
      cacheItems();
      render();
      if (snapshot.metadata.fromCache) setSync("offline", "Waiting for cloud connection");
      else if (getQueue().length || snapshot.metadata.hasPendingWrites) setSync("syncing", "Saving wishes…");
      else setSync("synced", "All wishes saved");
    }, error => {
      console.warn("Real-time updates unavailable:", error);
      setSync("offline", "Offline — showing saved wishes");
      state.unsubscribe?.();
      state.firebase = null;
    });
    flushQueue();
  } catch (error) {
    console.warn("Firebase could not load; using local storage:", error);
    state.firebase = null;
    setSync("offline", "Saved here — cloud unavailable");
  } finally {
    state.connecting = false;
  }
}

elements.passcodeForm.addEventListener("submit", async event => {
  event.preventDefault();
  startMusic();
  const valid = await unlock(elements.passcode.value);
  elements.passcodeError.hidden = valid;
  if (!valid) {
    elements.passcode.select();
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
      elements.passcode.closest(".gate-card").animate([{ transform: "translateX(-5px)" }, { transform: "translateX(5px)" }, { transform: "none" }], { duration: 220 });
    }
  }
});

elements.tabs.addEventListener("click", event => {
  const button = event.target.closest("[data-owner]");
  if (button) { state.activeList = button.dataset.owner; render(); }
});

elements.openNote.addEventListener("click", event => {
  if (state.person !== "her") return;
  sparkleBurst(event.currentTarget);
  state.noteOpened = true;
  render();
  requestAnimationFrame(() => elements.noteContent.focus?.());
});

elements.openSecondNote.addEventListener("click", () => {
  if (state.person !== "her") return;
  try {
    if (typeof elements.itineraryDialog.showModal === "function") elements.itineraryDialog.showModal();
    else elements.itineraryDialog.setAttribute("open", "");
  } catch (error) {
    console.warn("Native modal unavailable, opening the itinerary inline:", error);
    elements.itineraryDialog.setAttribute("open", "");
  }
  try { playSurpriseSound(); } catch (error) { console.warn("Bell unavailable", error); }
});

function closeItinerary() {
  if (typeof elements.itineraryDialog.close === "function") elements.itineraryDialog.close();
  else elements.itineraryDialog.removeAttribute("open");
}

elements.closeItinerary.addEventListener("click", closeItinerary);
elements.itineraryDialog.addEventListener("click", event => {
  if (event.target === elements.itineraryDialog) closeItinerary();
});

let swipeStartX = null;
elements.lists.addEventListener("touchstart", event => {
  swipeStartX = event.changedTouches[0]?.clientX ?? null;
}, { passive: true });
elements.lists.addEventListener("touchend", event => {
  if (swipeStartX == null || !matchMedia("(max-width: 760px)").matches) return;
  const distance = (event.changedTouches[0]?.clientX ?? swipeStartX) - swipeStartX;
  swipeStartX = null;
  if (Math.abs(distance) < 55) return;
  const currentIndex = PEOPLE.findIndex(person => person.id === state.activeList);
  const nextIndex = distance < 0 ? Math.min(currentIndex + 1, PEOPLE.length - 1) : Math.max(currentIndex - 1, 0);
  if (nextIndex !== currentIndex) { state.activeList = PEOPLE[nextIndex].id; render(); }
}, { passive: true });

elements.lists.addEventListener("click", event => {
  const add = event.target.closest(".add-button");
  if (add) { openItemDialog(add.dataset.owner); return; }
  const card = event.target.closest(".wish-card");
  if (!card) return;
  const item = state.items.find(entry => entry.id === card.dataset.id);
  if (!item) return;
  if (event.target.closest(".edit-item")) openItemDialog(item.owner, item);
  if (event.target.closest(".delete-item") && confirm(`Remove “${item.name}” from your wishlist?`)) { removeItem(item.id); showToast("Wish removed"); }
  if (event.target.closest(".claim-item")) {
    const updated = { ...item, purchasedBy: item.purchasedBy ? null : state.person, updatedAt: Date.now() };
    upsertItem(updated);
    requestAnimationFrame(() => {
      const updatedCard = elements.lists.querySelector(`[data-id="${CSS.escape(item.id)}"]`);
      updatedCard?.classList.add("bounce");
      sparkleBurst(updatedCard);
    });
    showToast(updated.purchasedBy ? "Secretly marked as yours 🎁" : "Purchase mark removed");
  }
});

elements.form.addEventListener("submit", event => {
  event.preventDefault();
  if (!elements.form.reportValidity()) return;
  const id = $("#item-id").value || makeId();
  const oldItem = state.items.find(item => item.id === id);
  const item = {
    id, owner: $("#item-owner").value, name: $("#item-name").value.trim(),
    note: $("#item-note").value.trim(),
    purchasedBy: oldItem?.purchasedBy || null,
    createdAt: oldItem?.createdAt || Date.now(), updatedAt: Date.now(),
  };
  upsertItem(item);
  elements.dialog.close();
  showToast(oldItem ? "Wish updated ✨" : "Wish added to the list ✨");
  if (!oldItem) sparkleBurst(document.querySelector(`.wishlist-column[data-owner="${item.owner}"] .add-button`));
});

$("#close-dialog").addEventListener("click", () => elements.dialog.close());
$("#cancel-dialog").addEventListener("click", () => elements.dialog.close());
elements.dialog.addEventListener("click", event => { if (event.target === elements.dialog) elements.dialog.close(); });
$("#switch-person").addEventListener("click", () => {
  sessionStorage.removeItem(UNLOCKED_KEY);
  localStorage.removeItem(PERSON_KEY);
  state.person = null;
  elements.clearAllData.hidden = true;
  elements.toast.classList.remove("show");
  elements.toast.textContent = "";
  state.activeList = "you";
  elements.app.hidden = true;
  elements.passcode.value = "";
  elements.passcodeError.hidden = true;
  elements.passcodeScreen.hidden = false;
  requestAnimationFrame(() => elements.passcode.focus());
});

elements.clearAllData.addEventListener("click", async () => {
  if (state.person !== "you") return;
  const confirmed = confirm("Clear every wish from both Adrian’s and Elijah’s lists? This cannot be undone unless Firestore has a separate backup.");
  if (!confirmed) return;

  const ids = state.items.map(item => item.id);
  state.items = [];
  cacheItems();
  const queue = getQueue();
  ids.forEach(id => queue.push({ type: "delete", id }));
  setQueue(queue);
  render();

  if (state.firebase && navigator.onLine) await flushQueue();
  else setSync("offline", "Local storage active");
  showToast("All wishlist data cleared");
});

window.addEventListener("online", () => {
  setSync("syncing", "Back online — syncing…");
  if (state.firebase) flushQueue(); else connectFirebase();
});
window.addEventListener("offline", () => setSync("offline", "Offline — changes kept locally"));

function startSnow() {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const canvas = $("#snow");
  const context = canvas.getContext("2d");
  let flakes = [];
  function resize() {
    const ratio = Math.min(devicePixelRatio || 1, 2);
    canvas.width = innerWidth * ratio; canvas.height = innerHeight * ratio;
    canvas.style.width = `${innerWidth}px`; canvas.style.height = `${innerHeight}px`;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    flakes = Array.from({ length: Math.min(75, Math.floor(innerWidth / 12)) }, () => ({ x: Math.random() * innerWidth, y: Math.random() * innerHeight, r: Math.random() * 2.2 + .7, speed: Math.random() * .45 + .18, drift: Math.random() * .3 - .15 }));
  }
  function draw() {
    context.clearRect(0, 0, innerWidth, innerHeight);
    context.fillStyle = "rgba(255,255,255,.78)";
    flakes.forEach(flake => {
      context.beginPath(); context.arc(flake.x, flake.y, flake.r, 0, Math.PI * 2); context.fill();
      flake.y += flake.speed; flake.x += flake.drift;
      if (flake.y > innerHeight + 5) { flake.y = -5; flake.x = Math.random() * innerWidth; }
    });
    requestAnimationFrame(draw);
  }
  resize(); addEventListener("resize", resize); draw();
}

startMusic();
loadInitialItems();
initialisePersonalText();
startSnow();
if (sessionStorage.getItem(UNLOCKED_KEY) === "true") {
  if (PEOPLE.some(person => person.id === state.person)) {
    elements.passcodeScreen.hidden = true;
    choosePerson(state.person);
  } else {
    sessionStorage.removeItem(UNLOCKED_KEY);
  }
}
