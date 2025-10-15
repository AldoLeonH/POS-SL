// ==============================
// KDS - Saint Latte (Scrum Board con depuración e historial)
// ==============================

import { db } from "./firebase.js";
import {
  collection,
  onSnapshot,
  query,
  orderBy,
  updateDoc,
  doc,
  getDocs,
  addDoc,
  deleteDoc
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const lists = {
  pending: document.getElementById('pending'),
  preparing: document.getElementById('preparing'),
  ready: document.getElementById('ready')
};
const btnClearReady = document.getElementById("btnClearReady");

// 🔔 Sonido
const newOrderSound = new Audio("https://actions.google.com/sounds/v1/alarms/beep_short.ogg");
newOrderSound.volume = 0.4;

let knownOrders = new Set();

// ---- Escucha pedidos en tiempo real ----
onSnapshot(query(collection(db, 'orders'), orderBy('createdAt', 'desc')), snap => {
  const orders = { pending: [], preparing: [], ready: [] };
  const seen = new Set();

  snap.forEach(d => {
    const data = d.data();
    const order = { id: d.id, ...data };
    const state = order.status || 'pending';
    if (orders[state]) orders[state].push(order);
    seen.add(d.id);

    if (!knownOrders.has(d.id)) {
      knownOrders.add(d.id);
      playNewOrderEffect(order);
    }
  });

  for (const id of knownOrders) {
    if (!seen.has(id)) knownOrders.delete(id);
  }

  renderBoard(orders);
});

// ---- Render tablero ----
function renderBoard(orders) {
  for (const key of Object.keys(lists)) {
    const container = lists[key];
    container.innerHTML = '';
    if (orders[key].length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty';
      empty.textContent = 'Sin pedidos';
      container.appendChild(empty);
      continue;
    }
    orders[key].forEach(order => container.appendChild(renderCard(order)));
  }
}

// ---- Crear tarjeta ----
function renderCard(o) {
  const card = document.createElement('div');
  card.className = 'card';
  card.draggable = true;

  card.addEventListener('dragstart', e => {
    e.dataTransfer.setData('id', o.id);
    e.dataTransfer.setData('status', o.status || 'pending');
  });

  const h = document.createElement('h3');
  h.textContent = `#${o.id.slice(-5)}`;
  card.appendChild(h);

  const lines = document.createElement('div');
  lines.className = 'lines';

  (o.items || []).forEach(li => {
    const line = document.createElement('div');
    line.textContent = `${li.qty} × ${li.name}`;
    if (li.notes) {
      const n = li.notes;
      let noteText = "";
      if (typeof n === "object") {
        const leche = n.leche ? `Leche: ${n.leche}` : "";
        const dulzor = n.dulzor ? ` • ${n.dulzor}` : "";
        const extras = n.extras ? ` • Extras: ${n.extras}` : "";
        noteText = `${leche}${dulzor}${extras}`.trim();
      } else {
        noteText = n;
      }
      if (noteText) {
        const note = document.createElement('div');
        note.className = 'note';
        note.textContent = noteText;
        line.appendChild(note);
      }
    }
    lines.appendChild(line);
  });

  card.appendChild(lines);

  const total = document.createElement('div');
  total.className = 'total';
  total.textContent = `Total: $${o.total}`;
  card.appendChild(total);

  // Timer visible
  if (o.status === "preparing" && o.startedAt) {
    const timer = document.createElement('div');
    timer.style.marginTop = '6px';
    timer.style.fontSize = '13px';
    timer.style.opacity = 0.8;
    updateTimer(timer, o.startedAt);
    card.appendChild(timer);
  }

  return card;
}

// ---- Drag & Drop ----
for (const [state, container] of Object.entries(lists)) {
  container.addEventListener('dragover', e => e.preventDefault());
  container.addEventListener('drop', async e => {
    e.preventDefault();
    const id = e.dataTransfer.getData('id');
    const prev = e.dataTransfer.getData('status');
    if (prev !== state) {
      await updateDoc(doc(db, 'orders', id), { status: state });
      container.style.outline = '2px solid #4ade80';
      setTimeout(() => (container.style.outline = ''), 600);
      if (state === "preparing" || state === "ready") printTicket(id, state);
      if (state === "preparing") await updateDoc(doc(db, 'orders', id), { startedAt: Date.now() });
    }
  });
}

// ---- Sonido nuevo pedido ----
function playNewOrderEffect(order) {
  try { newOrderSound.currentTime = 0; newOrderSound.play().catch(()=>{}); } catch {}
  const col = lists.pending;
  if (col) { col.style.boxShadow = "0 0 20px #f87171"; setTimeout(()=>col.style.boxShadow="",1000); }
}

// ---- Timer ----
function updateTimer(el, start) {
  const tick = () => {
    const diff = Math.floor((Date.now() - start) / 1000);
    const m = String(Math.floor(diff / 60)).padStart(2, '0');
    const s = String(diff % 60).padStart(2, '0');
    el.textContent = `⏱️ ${m}:${s}`;
  };
  tick(); setInterval(tick, 1000);
}

// ---- Mejor ticket imprimible ----
async function printTicket(id, status) {
  const ref = doc(db, 'orders', id);
  const snap = await getDocs(query(collection(db, 'orders')));
  const order = (await (await import("https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js")).getDoc(ref)).data();

  const content = `
    <h2 style="text-align:center;">Saint Latte</h2>
    <p><b>Pedido:</b> ${id.slice(-5)}<br>
    <b>Estado:</b> ${status.toUpperCase()}<br>
    <b>Fecha:</b> ${new Date().toLocaleString()}</p>
    <hr>
    <ul>
      ${(order.items || []).map(li => `
        <li>${li.qty} × ${li.name}
          ${li.notes ? `<br><small>${li.notes.leche || ''} ${li.notes.dulzor || ''} ${li.notes.extras ? 'Extras: ' + li.notes.extras : ''}</small>` : ''}
          — $${li.lineTotal}
        </li>`).join('')}
    </ul>
    <hr>
    <h3 style="text-align:right;">TOTAL: $${order.total}</h3>
  `;

  const win = window.open("", "_blank");
  win.document.write(`<html><body>${content}</body></html>`);
  win.document.close();
  win.print();
  win.close();
}

// ---- Depurar listos ----
btnClearReady.addEventListener('click', async () => {
  if (!confirm('¿Mover todos los pedidos listos a historial y limpiar la columna?')) return;
  const readySnap = await getDocs(query(collection(db, 'orders')));
  for (const docu of readySnap.docs) {
    const data = docu.data();
    if (data.status === 'ready') {
      await addDoc(collection(db, 'history'), {
        ...data,
        clearedAt: new Date().toISOString(),
        day: new Date().toLocaleDateString(),
        week: getWeekNumber(new Date()),
        month: new Date().getMonth() + 1,
        year: new Date().getFullYear()
      });
      await deleteDoc(doc(db, 'orders', docu.id));
    }
  }
  alert('✅ Pedidos listos movidos a historial.');
});

// ---- Función semana del año ----
function getWeekNumber(d) {
  d = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
}
