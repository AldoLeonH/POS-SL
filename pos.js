// ==============================
// POS - Saint Latte
// ==============================

// ---- Import Firebase ----
import { db } from "./firebase.js";
import {
  collection,
  getDocs,
  query,
  where,
  orderBy,
  addDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// ---- Elementos principales ----
const els = {
  tabs: document.getElementById('tabs'),
  products: document.getElementById('products'),
  emptyList: document.getElementById('emptyList'),
  search: document.getElementById('search'),
  ticket: document.getElementById('ticket'),
  ticketCount: document.getElementById('ticketCount'),
  grandTotal: document.getElementById('grandTotal'),
  btnSend: document.getElementById('btnSend'),
  btnClear: document.getElementById('btnClear'),
};

// ---- Variables globales ----
let categories = [];
let currentCategoryId = null;
let productsCache = new Map(); // categoryId -> productos
let cart = []; // productos del ticket

// ---- Inicialización ----
init();

async function init(){
  await loadCategories();
  if(categories.length) selectCategory(categories[0].id);

  els.search.addEventListener('input', () => renderProducts());
  els.btnClear.addEventListener('click', clearCart);
  els.btnSend.addEventListener('click', sendOrder);
}

// ==============================
// CATEGORÍAS Y PRODUCTOS
// ==============================
async function loadCategories(){
  const snap = await getDocs(query(collection(db, 'categories'), orderBy('sort')));
  categories = snap.docs.map(d => ({ id: d.id, ...d.data() }));
  els.tabs.innerHTML = '';
  categories.forEach(cat => {
    const b = document.createElement('div');
    b.className = 'tab';
    b.textContent = cat.name;
    b.style.borderColor = tiny(cat.color, 0.3);
    b.addEventListener('click', () => selectCategory(cat.id));
    els.tabs.appendChild(b);
  });
}

async function selectCategory(catId){
  currentCategoryId = catId;
  [...els.tabs.children].forEach(c => c.classList.remove('active'));
  const idx = categories.findIndex(c => c.id === catId);
  if(idx>=0) els.tabs.children[idx].classList.add('active');

  if(!productsCache.has(catId)){
    const q = query(collection(db,'products'), where('category','==',catId));
    const snap = await getDocs(q);
    const rows = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    productsCache.set(catId, rows);
  }
  renderProducts();
}

function renderProducts(){
  const list = (productsCache.get(currentCategoryId) || []);
  const term = els.search.value?.toLowerCase().trim();
  const filtered = term ? list.filter(p => p.name.toLowerCase().includes(term)) : list;

  els.products.innerHTML = '';
  if(!filtered.length){
    els.emptyList.style.display = 'block';
    return;
  }
  els.emptyList.style.display = 'none';

  for(const p of filtered){
    const card = document.createElement('div');
    card.className = 'product';
    card.onclick = () => openCustomizationModal(p);

    const tag = document.createElement('div');
    tag.className = 'tag';
    tag.style.background = p.colorTag || '#444';

    const name = document.createElement('div');
    name.className = 'name';
    name.textContent = p.name;

    const price = document.createElement('div');
    price.className = 'price';
    price.textContent = money(p.price || 0);

    card.append(tag, name, price);
    els.products.appendChild(card);
  }
}

// ==============================
// CARRITO / TICKET
// ==============================
function addToCart(p){
  const idx = cart.findIndex(i => i.id === p.id && JSON.stringify(i.notes) === JSON.stringify(p.notes));
  if(idx>=0){
    cart[idx].qty += 1;
  } else {
    cart.push({ id:p.id, name:p.name, price:(p.price||0), qty:1, colorTag:p.colorTag||'#444', notes:p.notes||null });
  }
  renderTicket();
}

function renderTicket(){
  els.ticket.innerHTML = '';
  let total = 0;
  let count = 0;

  for(const item of cart){
    const line = document.createElement('div');
    line.className = 'item';

    const qty = document.createElement('div');
    qty.className = 'qty';
    qty.textContent = item.qty;

    const title = document.createElement('div');
    title.className = 'title';
    title.textContent = item.name;

    // ✅ Notas personalizadas
    if(item.notes){
      const note = document.createElement('div');
      note.style.fontSize = '12px';
      note.style.opacity = 0.7;
      note.textContent = `${item.notes.leche || ''} • ${item.notes.dulzor || ''}${item.notes.extras ? ' • ' + item.notes.extras : ''}`;
      title.appendChild(note);
    }

    const lineTotal = document.createElement('div');
    lineTotal.className = 'total';
    lineTotal.textContent = money(item.price * item.qty);

    const remove = document.createElement('div');
    remove.className = 'remove';
    remove.textContent = '×';
    remove.title = 'Quitar 1';
    remove.onclick = (e) => { e.stopPropagation(); dec(item.id); };

    line.append(qty, title, lineTotal, remove);
    els.ticket.appendChild(line);

    total += item.price * item.qty;
    count += item.qty;
  }

  els.ticketCount.textContent = `${count} item${count === 1 ? '' : 's'}`;
  els.grandTotal.textContent = money(total);
}

function dec(id){
  const idx = cart.findIndex(i => i.id === id);
  if(idx>=0){
    cart[idx].qty -= 1;
    if(cart[idx].qty<=0) cart.splice(idx,1);
    renderTicket();
  }
}

function clearCart(){
  cart = [];
  renderTicket();
}

// ==============================
// ENVÍO A FIRESTORE
// ==============================
async function sendOrder(){
  if(cart.length===0){ alert('Agrega productos al ticket.'); return; }
  const total = cart.reduce((s,i)=>s+i.price*i.qty,0);

  const payload = {
    items: cart.map(i => ({
      productId: i.id,
      name: i.name,
      qty: i.qty,
      price: i.price,
      lineTotal: i.qty*i.price,
      notes: i.notes || null
    })),
    total,
    status: 'pending',
    createdAt: serverTimestamp()
  };

  try{
    await addDoc(collection(db,'orders'), payload);
    clearCart();
    alert('✅ Pedido enviado a cocina.');
  }catch(err){
    console.error(err);
    alert('❌ Error al enviar pedido.');
  }
}

// ==============================
// MODAL DE PERSONALIZACIÓN
// ==============================
const modal = document.getElementById("modalOverlay");
const modalTitle = document.getElementById("modalTitle");
const extrasList = document.getElementById("extrasList");
const milkSelect = document.getElementById("milkSelect");
const sugarSelect = document.getElementById("sugarSelect");
const btnAdd = document.getElementById("btnAdd");
const btnCancel = document.getElementById("btnCancel");

let modalProduct = null;

btnCancel.onclick = () => modal.style.display = "none";
btnAdd.onclick = () => confirmCustomization();

async function openCustomizationModal(p){
  modalProduct = p;
  modalTitle.textContent = `Personalizar ${p.name}`;
  milkSelect.value = "Entera";
  sugarSelect.value = "Normal";
  extrasList.innerHTML = "<p style='opacity:.7;font-size:14px;'>Cargando extras...</p>";
  modal.style.display = "flex";

  // Cargar extras dinámicamente
  const extrasCat = await findCategoryByName("Extras");
  if(!extrasCat){ extrasList.innerHTML = "<em>No hay extras</em>"; return; }

  const snap = await getDocs(query(collection(db,'products'), where('category','==',extrasCat.id)));
  extrasList.innerHTML = "";
  snap.docs.forEach(d=>{
    const ex = d.data();
    const el = document.createElement('div');
    el.className = 'extra';
    el.textContent = `${ex.name} (+$${ex.price})`;
    el.dataset.price = ex.price;
    el.dataset.name = ex.name;
    el.onclick = ()=> el.classList.toggle('active');
    extrasList.appendChild(el);
  });
}

function confirmCustomization(){
  const milk = milkSelect.value;
  const sugar = sugarSelect.value;
  const selectedExtras = [...extrasList.querySelectorAll('.extra.active')].map(el=>({
    name:el.dataset.name, price:parseFloat(el.dataset.price||0)
  }));
  const extraTotal = selectedExtras.reduce((a,b)=>a+b.price,0);

  const base = {...modalProduct};
  base.notes = { leche: milk, dulzor: sugar, extras: selectedExtras.map(e=>e.name).join(', ') };
  base.price = (base.price||0) + extraTotal;

  addToCart(base);
  modal.style.display = "none";
}

async function findCategoryByName(name){
  const snap = await getDocs(collection(db,'categories'));
  const match = snap.docs.find(d=>d.data().name===name);
  return match ? {id:match.id, ...match.data()} : null;
}

// ==============================
// UTILIDADES
// ==============================
function money(n){ return `$${(n||0).toFixed(0)}`; }
function tiny(hex,alpha=0.25){ return hexToRgba(hex,alpha); }
function hexToRgba(hex, a){
  if(!hex) return `rgba(255,255,255,${a})`;
  const h = hex.replace('#','');
  const bigint = parseInt(h,16);
  const r = (bigint >> 16) & 255;
  const g = (bigint >> 8) & 255;
  const b = bigint & 255;
  return `rgba(${r},${g},${b},${a})`;
}
