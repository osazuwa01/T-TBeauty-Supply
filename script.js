
import { db } from "./firebase.js";

import {
  collection,
  getDocs,
  query,
  where
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

// ========================================
// APPLICATION STATE
// ========================================

let products = [];
let searchTerm = "";
let selectedCategory = "All";
let cart = [];
let selectedDetailsProduct = null;

// ========================================
// MANUAL SHIPPING RATE SETTINGS
// These are store estimates, not live carrier quotes.
// ========================================
const SHIPPING = {
  flatRate: 5.99,
  freeShippingThreshold: 75,
  weightBrackets: [
    { max: 1, rate: 6.99, label: "Up to 1 lb" },
    { max: 3, rate: 8.99, label: "Over 1–3 lb" },
    { max: 5, rate: 10.99, label: "Over 3–5 lb" },
    { max: Infinity, rate: 14.99, label: "Over 5 lb" }
  ],
  // ZIP ranges are broad manual zones. Adjust these rates/ranges when needed.
  zipZones: [
    { min: 5, max: 6999, rate: 7.99, label: "Northeast" },
    { min: 7000, max: 19999, rate: 9.99, label: "Mid-Atlantic" },
    { min: 20000, max: 59999, rate: 10.99, label: "Central & South" },
    { min: 60000, max: 99999, rate: 12.99, label: "West & other US zones" }
  ]
};

// ========================================
// PAGE ELEMENTS
// ========================================

const productGrid = document.getElementById("productGrid");
const productSearch = document.getElementById("productSearch");
const productCount = document.getElementById("productCount");
const emptyMessage = document.getElementById("emptyMessage");
const categoryFilters = document.getElementById("categoryFilters");
const sortProducts = document.getElementById("sortProducts");

const cartButton = document.getElementById("cartButton");
const cartDrawer = document.getElementById("cartDrawer");
const cartOverlay = document.getElementById("cartOverlay");
const closeCartButton = document.getElementById("closeCart");
const cartItems = document.getElementById("cartItems");
const cartCount = document.getElementById("cartCount");
const cartSubtotal = document.getElementById("cartSubtotal");
const checkoutButton = document.getElementById("checkoutButton");

const menuToggle = document.getElementById("menuToggle");
const mainNav = document.getElementById("mainNav");
const yearElement = document.getElementById("year");

// ========================================
// RESTORE SHOPPING BAG
// ========================================

try {
  const savedCart = JSON.parse(
    localStorage.getItem("tandtCart") || "[]"
  );

  cart = Array.isArray(savedCart)
    ? savedCart.filter(item =>
        item &&
        typeof item.id === "string" &&
        Number.isInteger(item.quantity) &&
        item.quantity > 0
      )
    : [];
} catch {
  cart = [];
}

// ========================================
// HELPER FUNCTIONS
// ========================================

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

function formatPrice(value) {
  return Number(value || 0).toLocaleString("en-US", {
    style: "currency",
    currency: "USD"
  });
}

function getProductPrice(product) {
  const salePrice = Number(product.salePrice || 0);

  if (salePrice > 0) return salePrice;

  return Number(product.sellingPrice ?? product.price ?? 0);
}

function getProductImage(product) {
  const value = String(
    product.imageUrl ||
    product.imageURL ||
    product.image ||
    ""
  ).trim().replace(/^["']|["']$/g, "");

  if (!value) return "";

  if (
    /^(https?:)?\/\//i.test(value) ||
    value.startsWith("data:")
  ) {
    return value;
  }

  return new URL(
    value.replace(/\\/g, "/").replace(/^\.?\//, ""),
    document.baseURI
  ).href;
}

// ========================================
// MOBILE NAVIGATION
// ========================================

if (menuToggle && mainNav) {
  menuToggle.addEventListener("click", () => {
    mainNav.classList.toggle("active");

    const open = mainNav.classList.contains("active");

    menuToggle.textContent = open ? "✕" : "☰";
    menuToggle.setAttribute("aria-expanded", String(open));
  });

  mainNav.querySelectorAll("a").forEach(link => {
    link.addEventListener("click", () => {
      mainNav.classList.remove("active");
      menuToggle.textContent = "☰";
      menuToggle.setAttribute("aria-expanded", "false");
    });
  });
}

// ========================================
// COPYRIGHT YEAR
// ========================================

if (yearElement) {
  yearElement.textContent = new Date().getFullYear();
}

// ========================================
// LOAD PRODUCTS FROM FIREBASE
// ========================================

async function loadProducts() {
  if (!productGrid) return;

  productGrid.innerHTML =
    '<p class="loading-message">Loading our beauty collection...</p>';

  if (productCount) {
    productCount.textContent = "Loading products...";
  }

  try {
    const productQuery = query(
      collection(db, "Products"),
      where("isActive", "==", true)
    );

    const snapshot = await getDocs(productQuery);

    products = snapshot.docs.map(doc => ({
      id: doc.id,
      ...doc.data()
    }));

    cart = cart.filter(item =>
      products.some(product => product.id === item.id)
    );

    updateCart();
    displayProducts();

  } catch (error) {
    console.error("Firebase product loading error:", error);

    productGrid.innerHTML = `
      <p class="loading-message">
        We could not load our products. Please refresh and try again.
      </p>
    `;

    if (productCount) {
      productCount.textContent = "Products unavailable";
    }
  }
}

// ========================================
// DISPLAY PRODUCTS
// ========================================

function displayProducts() {
  if (!productGrid) return;

  let filtered = [...products];

  // CATEGORY FILTER
  if (selectedCategory !== "All") {
    filtered = filtered.filter(product =>
      String(product.category || "").trim().toLowerCase() ===
      selectedCategory.trim().toLowerCase()
    );
  }

  // SEARCH PRODUCTS
  if (searchTerm) {
    filtered = filtered.filter(product => {
      const searchableText = [
        product.name,
        product.sku,
        product.brand,
        product.category,
        product.description
      ].join(" ").toLowerCase();

      return searchableText.includes(searchTerm);
    });
  }

  // SORT PRODUCTS
  const sorting = sortProducts?.value || "featured";

  if (sorting === "price-low") {
    filtered.sort(
      (a, b) => getProductPrice(a) - getProductPrice(b)
    );
  } else if (sorting === "price-high") {
    filtered.sort(
      (a, b) => getProductPrice(b) - getProductPrice(a)
    );
  } else if (sorting === "name") {
    filtered.sort((a, b) =>
      String(a.name || "").localeCompare(String(b.name || ""))
    );
  }

  if (productCount) {
    productCount.textContent =
      `${filtered.length} product${filtered.length === 1 ? "" : "s"} found`;
  }

  if (emptyMessage) {
    emptyMessage.hidden = filtered.length !== 0;
  }

  if (filtered.length === 0) {
    productGrid.innerHTML = "";
    return;
  }

  productGrid.innerHTML = filtered.map(product => {
    const price = getProductPrice(product);
    const regularPrice = Number(
      product.sellingPrice || product.price || 0
    );
    const salePrice = Number(product.salePrice || 0);
    const stock = Number(product.stockQuantity || 0);
    const image = getProductImage(product);

    return `
      <article
        class="product-card"
        data-product-id="${escapeHTML(product.id)}"
      >

        <div class="product-image">

          ${
            image
              ? `<img
                   src="${escapeHTML(image)}"
                   alt="${escapeHTML(product.name || "Beauty product")}"
                   loading="lazy"
                   data-product-image
                 >`
              : `<div class="product-image-placeholder">
                   <span>T&T BEAUTY SUPPLY</span>
                   <small>Product image coming soon</small>
                 </div>`
          }

          ${
            salePrice > 0 && regularPrice > salePrice
              ? '<span class="product-badge">SALE</span>'
              : ""
          }

          ${
            image
              ? '<span class="image-view-hint">VIEW DETAILS</span>'
              : ""
          }

        </div>

        <div class="product-info">

          <p class="product-category">
            ${escapeHTML(product.category || "Beauty")}
          </p>

          <h3 class="product-name">
            ${escapeHTML(product.name || "Beauty Product")}
          </h3>

          <p class="product-description">
            ${escapeHTML(product.description || "")}
          </p>

          <p class="product-sku">
            SKU: ${escapeHTML(product.sku || "N/A")}
          </p>

          <p class="product-stock ${stock <= 0 ? "out" : ""}">
            ${stock > 0 ? "In Stock" : "Out of Stock"}
          </p>

          <div class="product-bottom">

            <div class="product-price">
              ${formatPrice(price)}

              ${
                salePrice > 0 && regularPrice > salePrice
                  ? `<span class="original-price">${formatPrice(regularPrice)}</span>`
                  : ""
              }
            </div>

            <button
              type="button"
              class="add-button"
              data-product-id="${escapeHTML(product.id)}"
              ${stock <= 0 ? "disabled" : ""}
            >
              ${stock > 0 ? "ADD TO BAG" : "OUT OF STOCK"}
            </button>

          </div>
        </div>
      </article>
    `;
  }).join("");

  // HANDLE PRODUCT IMAGE ERRORS
  productGrid.querySelectorAll("[data-product-image]").forEach(img => {
    img.addEventListener("error", () => {
      console.error("Product image failed to load:", img.src);

      const placeholder = document.createElement("div");

      placeholder.className = "product-image-placeholder";

      placeholder.innerHTML = `
        <span>T&T BEAUTY SUPPLY</span>
        <small>Product image unavailable</small>
      `;

      img.replaceWith(placeholder);
    }, { once: true });
  });
}

// ========================================
// PRODUCT SEARCH
// ========================================

if (productSearch) {
  productSearch.addEventListener("input", () => {
    searchTerm = productSearch.value.trim().toLowerCase();
    displayProducts();
  });

  productSearch.addEventListener("keydown", event => {
    if (event.key === "Enter") {
      event.preventDefault();

      searchTerm = productSearch.value.trim().toLowerCase();
      displayProducts();

      document.getElementById("shop")?.scrollIntoView({
        behavior: "smooth",
        block: "start"
      });
    }
  });
}

// ========================================
// CATEGORY FILTERS
// ========================================

if (categoryFilters) {
  categoryFilters.addEventListener("click", event => {
    const button = event.target.closest("[data-category]");

    if (!button) return;

    selectedCategory = button.dataset.category;

    categoryFilters.querySelectorAll(".filter-button").forEach(item => {
      item.classList.toggle("active", item === button);
    });

    displayProducts();
  });
}

// ========================================
// CATEGORY SHORTCUT CARDS
// ========================================

document.querySelectorAll("[data-category-link]").forEach(link => {
  link.addEventListener("click", () => {
    selectedCategory = link.dataset.categoryLink;

    categoryFilters?.querySelectorAll(".filter-button").forEach(button => {
      button.classList.toggle(
        "active",
        button.dataset.category === selectedCategory
      );
    });

    displayProducts();
  });
});

// ========================================
// SORT PRODUCTS
// ========================================

if (sortProducts) {
  sortProducts.addEventListener("change", displayProducts);
}

// ========================================
// SHOPPING BAG STORAGE
// ========================================

function saveCart() {
  localStorage.setItem("tandtCart", JSON.stringify(cart));
}

function updateCart() {
  if (!cartItems || !cartCount || !cartSubtotal) return;

  const quantity = cart.reduce(
    (total, item) => total + item.quantity,
    0
  );

  const subtotal = cart.reduce((total, item) => {
    const product = products.find(p => p.id === item.id);

    return total + (
      product
        ? getProductPrice(product) * item.quantity
        : 0
    );
  }, 0);

  cartCount.textContent = quantity;
  cartSubtotal.textContent = formatPrice(subtotal);

  if (cart.length === 0) {
    cartItems.innerHTML = `
      <p class="empty-cart">
        Your shopping bag is currently empty.
      </p>
    `;

    saveCart();
    return;
  }

  cartItems.innerHTML = cart.map(item => {
    const product = products.find(p => p.id === item.id);

    if (!product) return "";

    return `
      <div class="cart-item">

        <div class="cart-item-details">

          <h3>${escapeHTML(product.name)}</h3>

          <p>${formatPrice(getProductPrice(product))}</p>

          <div class="quantity-controls">

            <button
              type="button"
              data-cart-action="decrease"
              data-product-id="${escapeHTML(item.id)}"
            >−</button>

            <span>${item.quantity}</span>

            <button
              type="button"
              data-cart-action="increase"
              data-product-id="${escapeHTML(item.id)}"
            >+</button>

          </div>
        </div>

        <button
          type="button"
          class="remove-cart-item"
          data-cart-action="remove"
          data-product-id="${escapeHTML(item.id)}"
        >Remove</button>

      </div>
    `;
  }).join("");

  saveCart();
}

// ========================================
// ADD PRODUCT TO BAG
// ========================================

if (productGrid) {
  productGrid.addEventListener("click", event => {
    const button = event.target.closest(".add-button");

    if (!button) return;

    const product = products.find(
      p => p.id === button.dataset.productId
    );

    if (!product) return;

    const stock = Number(product.stockQuantity || 0);

    const existing = cart.find(item => item.id === product.id);

    const currentQuantity = existing ? existing.quantity : 0;

    if (currentQuantity >= stock) {
      alert("You have reached the available stock quantity.");
      return;
    }

    if (existing) {
      existing.quantity++;
    } else {
      cart.push({
        id: product.id,
        quantity: 1
      });
    }

    updateCart();

    button.textContent = "ADDED TO BAG";

    setTimeout(() => {
      button.textContent = "ADD TO BAG";
    }, 1000);
  });
}

// ========================================
// CART QUANTITY AND REMOVE
// ========================================

if (cartItems) {
  cartItems.addEventListener("click", event => {
    const button = event.target.closest("[data-cart-action]");

    if (!button) return;

    const id = button.dataset.productId;
    const action = button.dataset.cartAction;

    const item = cart.find(entry => entry.id === id);
    const product = products.find(entry => entry.id === id);

    if (!item || !product) return;

    if (action === "increase") {
      if (item.quantity >= Number(product.stockQuantity || 0)) {
        alert("You have reached the available stock quantity.");
        return;
      }

      item.quantity++;
    }

    if (action === "decrease") {
      item.quantity--;

      if (item.quantity <= 0) {
        cart = cart.filter(entry => entry.id !== id);
      }
    }

    if (action === "remove") {
      cart = cart.filter(entry => entry.id !== id);
    }

    updateCart();
  });
}

// ========================================
// OPEN AND CLOSE SHOPPING BAG
// ========================================

function openCart() {
  cartDrawer?.classList.add("active");
  cartOverlay?.classList.add("active");

  cartDrawer?.setAttribute("aria-hidden", "false");

  document.body.classList.add("cart-open");
}

function closeCart() {
  cartDrawer?.classList.remove("active");
  cartOverlay?.classList.remove("active");

  cartDrawer?.setAttribute("aria-hidden", "true");

  document.body.classList.remove("cart-open");
}

cartButton?.addEventListener("click", openCart);
closeCartButton?.addEventListener("click", closeCart);
cartOverlay?.addEventListener("click", closeCart);

// ========================================
// SHIPPING ESTIMATE CHECKOUT
// This calculates shipping only. It does not place an order or collect payment.
// ========================================

const shippingModal = document.createElement("div");
shippingModal.className = "shipping-modal";
shippingModal.setAttribute("aria-hidden", "true");
shippingModal.innerHTML = `
  <section class="shipping-panel" role="dialog" aria-modal="true" aria-labelledby="shippingTitle">
    <button type="button" class="shipping-close" aria-label="Close shipping estimate">×</button>
    <p class="shipping-eyebrow">T&T BEAUTY SUPPLY</p>
    <h2 id="shippingTitle">Shipping & Pickup</h2>
    <p class="shipping-intro">Choose how you would like to receive your order and review an estimated total.</p>

    <form id="shippingForm">
      <div class="shipping-form-grid">
        <label>Full name *<input id="shipName" name="name" autocomplete="name" required></label>
        <label>Email address *<input id="shipEmail" name="email" type="email" autocomplete="email" required></label>
        <label>Phone number<input id="shipPhone" name="phone" type="tel" autocomplete="tel"></label>
        <label>Delivery method *
          <select id="shippingMethod" required>
            <option value="flat">Flat-rate shipping — $5.99</option>
            <option value="weight">Weight-based shipping — from $6.99</option>
            <option value="zip">ZIP-code zone shipping — from $7.99</option>
            <option value="pickup">Local store pickup — Free</option>
          </select>
        </label>
      </div>

      <div id="shippingAddressFields" class="shipping-address-fields">
        <h3>Delivery address</h3>
        <label>Street address *<input id="shipAddress" autocomplete="address-line1"></label>
        <div class="shipping-form-grid">
          <label>City *<input id="shipCity" autocomplete="address-level2"></label>
          <label>State *
            <select id="shipState" autocomplete="address-level1">
              <option value="">Select state</option>
              <option>AL</option><option>AK</option><option>AZ</option><option>AR</option><option>CA</option><option>CO</option><option>CT</option><option>DE</option><option>FL</option><option>GA</option><option>HI</option><option>ID</option><option>IL</option><option>IN</option><option>IA</option><option>KS</option><option>KY</option><option>LA</option><option>ME</option><option>MD</option><option>MA</option><option>MI</option><option>MN</option><option>MS</option><option>MO</option><option>MT</option><option>NE</option><option>NV</option><option>NH</option><option>NJ</option><option>NM</option><option>NY</option><option>NC</option><option>ND</option><option>OH</option><option>OK</option><option>OR</option><option>PA</option><option>RI</option><option>SC</option><option>SD</option><option>TN</option><option>TX</option><option>UT</option><option>VT</option><option>VA</option><option>WA</option><option>WV</option><option>WI</option><option>WY</option><option>DC</option>
            </select>
          </label>
          <label>ZIP code *<input id="shipZip" inputmode="numeric" autocomplete="postal-code" maxlength="5" pattern="[0-9]{5}"></label>
        </div>
        <p class="shipping-note">Shipping is currently available within the United States only.</p>
      </div>

      <div class="shipping-estimate-card" aria-live="polite">
        <div><span>Items subtotal</span><strong id="shippingSubtotal">$0.00</strong></div>
        <div><span>Shipping estimate</span><strong id="shippingCost">Enter details to calculate</strong></div>
        <div class="shipping-total"><span>Estimated total</span><strong id="shippingTotal">$0.00</strong></div>
        <p id="shippingExplanation" class="shipping-explanation">Shipping rates are manual estimates and are not live USPS or carrier quotes.</p>
      </div>

      <p id="shippingMessage" class="shipping-message" role="status"></p>
      <div class="shipping-actions">
        <button type="button" class="shipping-secondary" id="cancelShipping">Back to bag</button>
        <button type="submit" class="shipping-primary">CALCULATE ESTIMATE</button>
      </div>
    </form>
  </section>
`;
document.body.appendChild(shippingModal);

const shippingForm = shippingModal.querySelector("#shippingForm");
const shippingMethod = shippingModal.querySelector("#shippingMethod");
const shippingAddressFields = shippingModal.querySelector("#shippingAddressFields");
const shippingSubtotal = shippingModal.querySelector("#shippingSubtotal");
const shippingCost = shippingModal.querySelector("#shippingCost");
const shippingTotal = shippingModal.querySelector("#shippingTotal");
const shippingExplanation = shippingModal.querySelector("#shippingExplanation");
const shippingMessage = shippingModal.querySelector("#shippingMessage");

function getCartSubtotal() {
  return cart.reduce((total, item) => {
    const product = products.find(entry => entry.id === item.id);
    return total + (product ? getProductPrice(product) * item.quantity : 0);
  }, 0);
}

function getCartWeight() {
  let total = 0;
  for (const item of cart) {
    const product = products.find(entry => entry.id === item.id);
    const weight = Number(product?.weightLb ?? product?.weight ?? 0);
    if (!product || !Number.isFinite(weight) || weight <= 0) return null;
    total += weight * item.quantity;
  }
  return total;
}

function getShippingQuote(method, zip) {
  const subtotal = getCartSubtotal();
  if (method === "pickup") return { cost: 0, description: "Free local pickup at T&T Beauty Supply." };
  if (subtotal >= SHIPPING.freeShippingThreshold) {
    return { cost: 0, description: "Your order qualifies for free shipping (subtotal $75 or more)." };
  }
  if (method === "flat") return { cost: SHIPPING.flatRate, description: "Manual flat-rate shipping estimate." };
  if (method === "weight") {
    const weight = getCartWeight();
    if (weight === null) return { error: "Add a product weight in the admin dashboard for every item in your bag before using weight-based shipping." };
    const bracket = SHIPPING.weightBrackets.find(item => weight <= item.max);
    return { cost: bracket.rate, description: `Estimated packed item weight: ${weight.toFixed(2)} lb (${bracket.label}).` };
  }
  if (method === "zip") {
    if (!/^\d{5}$/.test(zip || "")) return { error: "Enter a valid 5-digit US ZIP code to calculate ZIP-zone shipping." };
    const numericZip = Number(zip);
    const zone = SHIPPING.zipZones.find(item => numericZip >= item.min && numericZip <= item.max);
    if (!zone) return { error: "We could not match that ZIP code to a configured shipping zone. Please choose flat-rate shipping or contact the store." };
    return { cost: zone.rate, description: `${zone.label} ZIP-zone manual estimate.` };
  }
  return { error: "Select a delivery method." };
}

function updateShippingAddressVisibility() {
  const pickup = shippingMethod.value === "pickup";
  shippingAddressFields.hidden = pickup;
  ["shipAddress", "shipCity", "shipState", "shipZip"].forEach(id => {
    const field = shippingModal.querySelector(`#${id}`);
    field.required = !pickup;
  });
  updateShippingPreview();
}

function updateShippingPreview() {
  const subtotal = getCartSubtotal();
  shippingSubtotal.textContent = formatPrice(subtotal);
  const quote = getShippingQuote(shippingMethod.value, shippingModal.querySelector("#shipZip").value.trim());
  if (quote.error) {
    shippingCost.textContent = "Not available yet";
    shippingTotal.textContent = formatPrice(subtotal);
    shippingExplanation.textContent = quote.error;
  } else {
    shippingCost.textContent = quote.cost === 0 ? "FREE" : formatPrice(quote.cost);
    shippingTotal.textContent = formatPrice(subtotal + quote.cost);
    shippingExplanation.textContent = quote.description + " Rates are manual estimates, not live carrier quotes.";
  }
}

function openShippingEstimate() {
  if (!cart.length) {
    alert("Your shopping bag is empty.");
    return;
  }
  shippingMessage.textContent = "";
  shippingSubtotal.textContent = formatPrice(getCartSubtotal());
  shippingModal.classList.add("active");
  shippingModal.setAttribute("aria-hidden", "false");
  document.body.classList.add("shipping-open");
  updateShippingAddressVisibility();
  shippingModal.querySelector("#shipName").focus();
}

function closeShippingEstimate() {
  shippingModal.classList.remove("active");
  shippingModal.setAttribute("aria-hidden", "true");
  document.body.classList.remove("shipping-open");
}

checkoutButton?.addEventListener("click", openShippingEstimate);
shippingModal.querySelector(".shipping-close").addEventListener("click", closeShippingEstimate);
shippingModal.querySelector("#cancelShipping").addEventListener("click", closeShippingEstimate);
shippingMethod.addEventListener("change", updateShippingAddressVisibility);
shippingModal.querySelector("#shipZip").addEventListener("input", updateShippingPreview);
shippingForm.addEventListener("submit", event => {
  event.preventDefault();
  if (!shippingForm.reportValidity()) return;
  const quote = getShippingQuote(shippingMethod.value, shippingModal.querySelector("#shipZip").value.trim());
  if (quote.error) {
    shippingMessage.textContent = quote.error;
    updateShippingPreview();
    return;
  }
  shippingMessage.textContent = `Estimate calculated: ${formatPrice(getCartSubtotal() + quote.cost)} total. This is a shipping estimate only; an online order has not been submitted and payment has not been taken.`;
  updateShippingPreview();
});
shippingModal.addEventListener("click", event => {
  if (event.target === shippingModal) closeShippingEstimate();
});

// ========================================
// FULL PRODUCT DETAILS VIEWER
// ========================================

const productDetailsModal = document.createElement("div");

productDetailsModal.className = "product-details-modal";

productDetailsModal.setAttribute("aria-hidden", "true");

productDetailsModal.innerHTML = `
  <div
    class="product-details-container"
    role="dialog"
    aria-modal="true"
    aria-label="Product details"
  >

    <button
      type="button"
      class="product-details-close"
      aria-label="Close product details"
    >×</button>

    <div class="product-details-layout">

      <div class="product-details-image">
        <img src="" alt="Product image">
      </div>

      <div class="product-details-info">

        <p class="details-brand"></p>

        <h2 class="details-name"></h2>

        <p class="details-sku"></p>

        <h3 class="details-price"></h3>

        <p class="details-stock"></p>

        <div class="details-description">
          <h3>Product Details</h3>
          <p></p>
        </div>

        <div class="details-quantity">

          <label for="detailsQuantity">
            Quantity
          </label>

          <input
            type="number"
            id="detailsQuantity"
            min="1"
            value="1"
          >

        </div>

        <button
          type="button"
          class="details-add-button"
        >
          ADD TO BAG
        </button>

      </div>

    </div>
  </div>
`;

document.body.appendChild(productDetailsModal);

// DETAILS ELEMENTS

const detailsImage =
  productDetailsModal.querySelector(".product-details-image img");

const detailsBrand =
  productDetailsModal.querySelector(".details-brand");

const detailsName =
  productDetailsModal.querySelector(".details-name");

const detailsSku =
  productDetailsModal.querySelector(".details-sku");

const detailsPrice =
  productDetailsModal.querySelector(".details-price");

const detailsStock =
  productDetailsModal.querySelector(".details-stock");

const detailsDescription =
  productDetailsModal.querySelector(".details-description p");

const detailsQuantity =
  productDetailsModal.querySelector("#detailsQuantity");

const detailsAddButton =
  productDetailsModal.querySelector(".details-add-button");

const detailsCloseButton =
  productDetailsModal.querySelector(".product-details-close");

// ========================================
// OPEN PRODUCT DETAILS
// ========================================

function openProductDetails(product) {
  const image = getProductImage(product);

  if (!image) {
    alert("This product does not have an image available.");
    return;
  }

  selectedDetailsProduct = product;

  detailsImage.src = image;

  detailsImage.alt =
    product.name || "Product image";

  detailsBrand.textContent =
    product.brand || "T&T Beauty Supply";

  detailsName.textContent =
    product.name || "Beauty Product";

  detailsSku.textContent =
    "SKU: " + (product.sku || "N/A");

  detailsPrice.textContent =
    formatPrice(getProductPrice(product));

  const stock = Number(product.stockQuantity || 0);

  detailsStock.textContent =
    stock > 0
      ? `${stock} available in stock`
      : "Currently out of stock";

  detailsDescription.textContent =
    product.description || "No product description available.";

  detailsQuantity.value = "1";
  detailsQuantity.max = String(Math.max(stock, 1));

  detailsQuantity.disabled = stock <= 0;

  detailsAddButton.disabled = stock <= 0;

  detailsAddButton.textContent =
    stock > 0 ? "ADD TO BAG" : "OUT OF STOCK";

  productDetailsModal.classList.add("active");

  productDetailsModal.setAttribute("aria-hidden", "false");

  document.body.classList.add("product-details-open");

  detailsCloseButton.focus();
}

// ========================================
// CLOSE PRODUCT DETAILS
// ========================================

function closeProductDetails() {
  productDetailsModal.classList.remove("active");

  productDetailsModal.setAttribute("aria-hidden", "true");

  document.body.classList.remove("product-details-open");

  detailsImage.src = "";

  selectedDetailsProduct = null;
}

// ========================================
// CLICK PRODUCT IMAGE TO OPEN DETAILS
// ========================================

productGrid?.addEventListener("click", event => {
  const image = event.target.closest(".product-image img");

  if (!image) return;

  const card = image.closest(".product-card");

  const productId = card?.dataset.productId;

  const product = products.find(
    item => item.id === productId
  );

  if (product) {
    openProductDetails(product);
  }
});

// ========================================
// ADD TO BAG FROM PRODUCT DETAILS
// ========================================

detailsAddButton.addEventListener("click", () => {
  if (!selectedDetailsProduct) return;

  const product = selectedDetailsProduct;

  const quantity = Number(detailsQuantity.value);

  const stock = Number(product.stockQuantity || 0);

  if (
    !Number.isInteger(quantity) ||
    quantity < 1
  ) {
    alert("Please enter a valid quantity.");
    return;
  }

  const existing = cart.find(
    item => item.id === product.id
  );

  const currentQuantity = existing
    ? existing.quantity
    : 0;

  if (currentQuantity + quantity > stock) {
    alert("The requested quantity exceeds available stock.");
    return;
  }

  if (existing) {
    existing.quantity += quantity;
  } else {
    cart.push({
      id: product.id,
      quantity
    });
  }

  updateCart();

  detailsAddButton.textContent = "ADDED TO BAG";

  setTimeout(() => {
    if (selectedDetailsProduct) {
      detailsAddButton.textContent = "ADD TO BAG";
    }
  }, 1200);
});

// ========================================
// CLOSE DETAILS EVENTS
// ========================================

detailsCloseButton.addEventListener(
  "click",
  closeProductDetails
);

productDetailsModal.addEventListener("click", event => {
  if (event.target === productDetailsModal) {
    closeProductDetails();
  }
});

document.addEventListener("keydown", event => {
  if (
    event.key === "Escape" &&
    productDetailsModal.classList.contains("active")
  ) {
    closeProductDetails();
  }

  if (
    event.key === "Escape" &&
    cartDrawer?.classList.contains("active")
  ) {
    closeCart();
  }

  if (event.key === "Escape" && shippingModal.classList.contains("active")) {
    closeShippingEstimate();
  }
});

// ========================================
// START STOREFRONT
// ========================================

loadProducts();
