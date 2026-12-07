'use strict';

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
const byId = new Map(MENU.map(item => [item.id, item]));
const money = value => new Intl.NumberFormat('ru-RU').format(value) + ' ₽';
const icon = (id, size = 20) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><use href="assets/icons.svg#${id}"></use></svg>`;
const escapeHtml = text => String(text).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const cartKey = 'kroshka-cart-v1';
const receiptKey = 'kroshka-receipt-v1';
const page = document.body.dataset.page;
const address = 'Липовый переулок, 7';
const qtyWord = n => n % 10 === 1 && n % 100 !== 11 ? 'позиция' : n % 10 >= 2 && n % 10 <= 4 && !(n % 100 >= 12 && n % 100 <= 14) ? 'позиции' : 'позиций';

function readCart() {
  try {
    const saved = JSON.parse(localStorage.getItem(cartKey)) || {};
    return Object.fromEntries(Object.entries(saved).filter(([id, n]) => byId.has(id) && Number.isInteger(n) && n > 0 && n <= 99));
  } catch { return {}; }
}
let cart = readCart();
const cartCount = () => Object.values(cart).reduce((sum, qty) => sum + qty, 0);
const cartTotal = () => Object.entries(cart).reduce((sum, [id, qty]) => sum + byId.get(id).price * qty, 0);
const say = message => { $('#status').textContent = message; };
function saveCart() {
  localStorage.setItem(cartKey, JSON.stringify(cart));
}
function quantityControl(id) {
  const name = byId.get(id).name;
  const count = cart[id] || 0;
  if (!count) return `<button class="add" type="button" data-change="1" data-id="${id}" aria-label="Добавить ${name} в корзину">${icon('plus',18)}</button>`;
  return `<div class="stepper"><button type="button" data-change="-1" data-id="${id}" aria-label="Уменьшить количество «${name}»">${icon('minus',15)}</button><span>${count}</span><button type="button" data-change="1" data-id="${id}" aria-label="Увеличить количество «${name}»" ${count>=99?'disabled':''}>${icon('plus',15)}</button></div>`;
}
function refreshCart() {
  const qty = cartCount();
  $$('[data-cart-count]').forEach(el => {el.textContent = qty;});
  $('.cart-link').setAttribute('aria-label', `Корзина, ${qty} шт., ${money(cartTotal())}`);
  $$('[data-stepper]').forEach(el => {el.innerHTML = quantityControl(el.dataset.stepper);});
}
function changeQuantity(id, delta) {
  if (!byId.has(id)) return;
  const qty = Math.max(0, Math.min(99, (cart[id] || 0) + delta));
  if (qty) cart[id] = qty;
  else delete cart[id];
  saveCart();
  if (page === 'order') renderOrder();
  refreshCart();
  say(`${byId.get(id).name}, ${qty} шт. В корзине на ${money(cartTotal())}.`);
}
document.addEventListener('click', event => {
  const button = event.target.closest('button[data-change]');
  if (!button) return;
  const {id, change} = button.dataset;
  const keyboard = event.detail === 0;
  changeQuantity(id, Number(change));
  if (keyboard) {
    const scope = $('dialog[open]') || document;
    const target = $(`[data-id="${id}"][data-change="${change}"]:not(:disabled)`,scope) || $(`button[data-id="${id}"]:not(:disabled)`,scope) || $('#order-content button, #order-content a');
    if (target) target.focus({preventScroll:true});
  }
});
const mobileToggle = $('.mobile-toggle');
function closeNav() {
  $('#mobile-nav').hidden = true;
  mobileToggle.setAttribute('aria-expanded','false');
  mobileToggle.setAttribute('aria-label','Открыть навигацию');
}
mobileToggle.addEventListener('click', () => {
  if (!$('#mobile-nav').hidden) return closeNav();
  $('#mobile-nav').hidden = false;
  mobileToggle.setAttribute('aria-expanded','true');
  mobileToggle.setAttribute('aria-label','Закрыть навигацию');
});
$('#mobile-nav').addEventListener('click', closeNav);
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !$('#mobile-nav').hidden) {closeNav(); mobileToggle.focus();}
});
function initMenu() {
  const filters = $$('[data-filter]');
  const categoryIds = filters.map(button => button.dataset.filter);
  const knownCategory = () => categoryIds.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'all';
  let category = knownCategory();
  let limit = 8;
  const search = $('#search');
  const dialog = $('#product-dialog');
  function filterMenu() {
    const query = search.value.toLocaleLowerCase('ru').replaceAll('ё','е').trim();
    const found = MENU.filter(item => (category === 'all' || item.cat === category) && item.name.toLocaleLowerCase('ru').replaceAll('ё','е').includes(query));
    const visible = new Set(found.slice(0,limit).map(item=>item.id));
    $$('[data-product]').forEach(el => {el.hidden = !visible.has(el.dataset.product);});
    filters.forEach(button => button.setAttribute('aria-pressed',String(category === button.dataset.filter)));
    $('#found-count').textContent = found.length;
    $('#found-count').setAttribute('aria-label', `${found.length} ${qtyWord(found.length)}`);
    $('#no-results').hidden = !!found.length;
    $('#show-more').hidden = limit >= found.length;
    $('#show-more').textContent = `Показать ещё ${Math.min(8,found.length-limit)}`;
    say(`В меню ${found.length} ${qtyWord(found.length)}`);
  }
  function selectCategory(id) {
    category = id; limit = 8;
    history.replaceState(null,'','#'+(id==='all'?'menu':id));
    filterMenu();
  }
  filters.forEach(button => button.addEventListener('click', () => selectCategory(button.dataset.filter)));
  $$('[data-category-link]').forEach(link => link.addEventListener('click',event => {
    event.preventDefault();
    search.value = '';
    selectCategory(link.dataset.categoryLink);
    $('#menu').scrollIntoView();
    $(`[data-filter="${category}"]`).focus({preventScroll:true});
  }));
  function resetMenu() {
    search.value = '';
    selectCategory('all');
    $('#menu').scrollIntoView();
  }
  $$('.hero-cta,.head-links a[href="index.html#menu"],#mobile-nav a[href="index.html#menu"]').forEach(link => link.addEventListener('click', event => {event.preventDefault();resetMenu();}));
  $('#search-btn').addEventListener('click',() => {
    $('#search-btn').hidden = true;$('#search-btn').setAttribute('aria-expanded','true');$('#search-box').hidden=false;search.focus();
  });
  function closeSearch() {
    search.value='';$('#search-box').hidden=true;$('#search-btn').hidden=false;
    $('#search-btn').setAttribute('aria-expanded','false');$('#search-btn').focus();limit=8;filterMenu();
  }
  $('#search-close').addEventListener('click',closeSearch);
  search.addEventListener('input',()=>{limit=8;filterMenu();});
  search.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();closeSearch();}});
  $('#show-more').addEventListener('click',event=>{
    const visibleBefore = new Set($$('[data-product]:not([hidden])'));
    limit+=8;filterMenu();
    if(event.detail===0) $$('[data-product]:not([hidden])').find(el=>!visibleBefore.has(el))?.querySelector('button').focus();
  });
  $('.products').addEventListener('click',event=>{
    const btn=event.target.closest('[data-open]');if(!btn)return;
    const item=byId.get(btn.dataset.open);
    $('.dialog-body',dialog).innerHTML=`<button type="button" class="dialog-close icon-button" aria-label="Закрыть карточку">${icon('close')}</button><div class="detail-art" style="--art:${item.bg}"><img src="assets/${item.photo}.webp" alt="${item.alt}"></div><div class="detail-copy"><span class="portion">${item.size}</span><h2 id="detail-title">${item.name}</h2><p>${item.desc}</p><div class="detail-foot"><strong>${money(item.price)}</strong><div data-stepper="${item.id}">${quantityControl(item.id)}</div></div></div>`;
    $('.dialog-close',dialog).addEventListener('click',()=>dialog.close());
    dialog.showModal();
  });
  dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close();});
  filterMenu();
  if (category !== 'all') requestAnimationFrame(()=>$('#menu').scrollIntoView({behavior:'instant'}));
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let scene;
  function setMotion(){
    scene?.destroy();scene=null;
    $$('[data-sc-parallax]').forEach(el=>el.style.removeProperty('transform'));
    if(!motion.matches && window.ScrollCraft)scene=window.ScrollCraft.mount(document);
  }
  setMotion();motion.addEventListener('change',setMotion);
}

// Moscow pickup windows, always at least fifteen minutes after the current time.
function pickupSlots() {
  const zoned=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Moscow',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date());
  const [day,hm]=zoned.split(' ');
  const [h,m]=hm.split(':').map(Number);
  const slots=[];
  const from=Math.max(480,Math.ceil((h*60+m+15)/15)*15);
  for(let offset=0;offset<=1;offset++){
    const d=new Date(day+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+offset);
    const date=d.toISOString().slice(0,10);
    const dateText=new Intl.DateTimeFormat('ru',{day:'numeric',month:'long',timeZone:'UTC'}).format(d);
    for(let n=offset?480:from;n<=1185;n+=15){
      const time=String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
      slots.push({id:date+'T'+time,label:(offset?'Завтра':'Сегодня')+', '+dateText+' в '+time});
    }
  }
  return slots;
}
const menuLink=`<a class="primary-btn" href="index.html#menu">Вернуться в меню ${icon('arrow',18)}</a>`;
function renderOrder() {
  const root=$('#order-content');
  if(!cartCount()){
    root.innerHTML=`<div class="empty-state"><img src="assets/flower.svg" alt="" width="62" height="62"><h2>Корзина пока пуста</h2><p>Загляните в меню за кофе и чем-нибудь к нему.</p>${menuLink}</div>`;
    return;
  }
  if(!$('#pickup-form')){
    const options=pickupSlots().map(s=>`<option value="${s.id}">${s.label}</option>`).join('');
    root.innerHTML=`<div class="order-grid"><section class="order-panel"><h2>Ваш выбор</h2><div id="order-lines"></div><a class="text-link" href="index.html#menu">${icon('plus',17)} Добавить из меню</a></section><form class="checkout" id="pickup-form" novalidate><h2>Самовывоз</h2><p class="pickup-address">${icon('pin',18)} ${address}</p><label for="pickup-name">Имя на стакане</label><input id="pickup-name" name="name" autocomplete="off" maxlength="40" placeholder="Например, Саша" required aria-describedby="name-error"><p class="error" id="name-error" hidden>Введите имя или псевдоним.</p><label for="pickup-time">Время самовывоза <small>(мск)</small></label><select id="pickup-time" name="time">${options}</select><p class="error" id="time-error" hidden>Это время уже прошло. Выберите новое время.</p><div class="total"><span>Итого</span><strong id="order-total"></strong></div><p class="demo-note">Демонстрационный заказ. Оплата и приготовление не предусмотрены.</p><button class="primary-btn" type="submit">Подтвердить демозаказ ${icon('arrow',17)}</button></form></div>`;
    $('#pickup-form').addEventListener('submit',submitOrder);
    $('#pickup-name').addEventListener('input',()=>{
      if($('#pickup-name').value.trim()){$('#name-error').hidden=true;$('#pickup-name').removeAttribute('aria-invalid');}
    });
    $('#pickup-time').addEventListener('change',()=>{$('#time-error').hidden=true;$('#pickup-time').removeAttribute('aria-invalid');});
  }
  $('#order-lines').innerHTML=Object.entries(cart).map(([id,qty])=>{
    const item=byId.get(id);
    return `<div class="order-line"><div class="thumb" style="--art:${item.bg}"><img src="assets/${item.photo}.webp" alt=""></div><div class="order-item-name"><h3>${item.name}</h3><span>${item.size} · ${money(item.price)}</span></div><div data-stepper="${id}">${quantityControl(id)}</div><strong>${money(item.price*qty)}</strong></div>`;
  }).join('');
  $('#order-total').textContent=money(cartTotal());
}
function submitOrder(event){
  event.preventDefault();
  const field=$('#pickup-name');
  if(!field.value.trim()){
    $('#name-error').hidden=false;field.setAttribute('aria-invalid','true');field.focus();return;
  }
  const time=$('#pickup-time');
  const slots=pickupSlots();
  const chosen=slots.find(slot=>slot.id===time.value);
  if(!chosen){
    time.innerHTML=slots.map(s=>`<option value="${s.id}">${s.label}</option>`).join('');
    $('#time-error').hidden=false;time.setAttribute('aria-invalid','true');time.focus();return;
  }
  const receipt={number:String(crypto.getRandomValues(new Uint32Array(1))[0]%90000+10000),name:field.value.trim(),time:chosen.label,items:Object.entries(cart).map(([id,qty])=>({id,qty})),total:cartTotal()};
  if(!receipt.items.length){renderOrder();return;}
  sessionStorage.setItem(receiptKey,JSON.stringify(receipt));cart={};saveCart();location.assign('confirmation.html');
}
function renderReceipt(){
  const root=$('#confirmation');
  let receipt;
  try {receipt=JSON.parse(sessionStorage.getItem(receiptKey));}catch{}
  if(!receipt||!Array.isArray(receipt.items)||!receipt.items.every(line=>byId.has(line.id))){
    root.innerHTML=`<div class="empty-state"><h1>Здесь появится ваш демозаказ</h1>${menuLink}</div>`;return;
  }
  const lines=receipt.items.map(({id,qty})=>`<li><span>${byId.get(id).name} <small>× ${Number(qty)}</small></span><strong>${money(byId.get(id).price*qty)}</strong></li>`).join('');
  root.innerHTML=`<section class="receipt"><img src="assets/flower.svg" width="62" height="62" alt=""><p class="eyebrow">ДЕМОЗАКАЗ № ${escapeHtml(receipt.number)}</p><h1>Демозаказ собран!</h1><p class="receipt-intro">На стакане будет имя «${escapeHtml(receipt.name)}».</p><div class="receipt-meta"><p>${icon('clock',18)} ${escapeHtml(receipt.time)} (мск)</p><p>${icon('pin',18)} ${address}</p></div><ul class="receipt-lines">${lines}</ul><div class="total"><span>Итого</span><strong>${money(receipt.total)}</strong></div><p class="demo-note">Это пробный заказ. Деньги не списаны, заказ в кофейню не отправлен.</p>${menuLink}</section>`;
}
if (page==='home') initMenu();
if (page==='order') renderOrder();
if (page==='confirmation') renderReceipt();
refreshCart();
function syncCart(){
  cart=readCart();
  if(page==='order')renderOrder();
  refreshCart();
}
window.addEventListener('storage',e=>{if(e.key===cartKey||e.key===null)syncCart();});
window.addEventListener('pageshow',e=>{if(e.persisted)syncCart();});
