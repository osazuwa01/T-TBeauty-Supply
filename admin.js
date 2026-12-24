
import { db, auth } from "./firebase.js";

import {
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  sendPasswordResetEmail
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";

import {
  collection,
  addDoc,
  getDocs,
  doc,
  updateDoc,
  deleteDoc,
  query,
  orderBy
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";


// ========================================
// ADMIN SETTINGS
// ========================================

const ADMIN_UID = "jJaQiGZzqgOMzXXVaOe6iBBUifk2";


// ========================================
// PAGE ELEMENTS
// ========================================

const adminMain = document.querySelector(".admin-main");

const loginSection = document.getElementById("loginSection");
const loginView = document.getElementById("loginView");
const resetView = document.getElementById("resetView");

const loginForm = document.getElementById("loginForm");
const loginMessage = document.getElementById("loginMessage");

const forgotPassword = document.getElementById("forgotPassword");
const resetForm = document.getElementById("resetForm");
const resetEmail = document.getElementById("resetEmail");
const resetMessage = document.getElementById("resetMessage");
const backToLogin = document.getElementById("backToLogin");

const logoutBtn = document.getElementById("logoutBtn");

const productForm = document.getElementById("productForm");
const inventoryTable = document.getElementById("inventoryTable");
const inventorySearch = document.getElementById("inventorySearch");

const formMessage = document.getElementById("formMessage");
const productImageUrl = document.getElementById("productImageUrl");
const imagePreview = document.getElementById("imagePreview");

const cancelEditButton = document.getElementById("cancelEditButton");

let products = [];
let editingProductId = null;


// ========================================
// AUTHORIZATION
// ========================================

function checkAdmin() {
  return auth.currentUser &&
    auth.currentUser.uid === ADMIN_UID;
}


function updatePageAccess(isAdmin) {
  adminMain.classList.toggle("is-authenticated", isAdmin);
  loginSection.hidden = isAdmin;
  logoutBtn.hidden = !isAdmin;
}


// ========================================
// IMAGE PREVIEW
// ========================================

function showImagePreview(path) {
  const imagePath = String(path || "").trim();

  imagePreview.replaceChildren();

  if (!imagePath) {
    imagePreview.textContent =
      "Product image preview will appear here.";
    return;
  }

  const image = document.createElement("img");

  image.alt = "Product image preview";
  image.src = imagePath;
  image.style.maxWidth = "180px";
  image.style.maxHeight = "180px";
  image.style.objectFit = "contain";

  image.addEventListener("error", () => {
    imagePreview.textContent =
      "Image could not be found. Check the image path.";
  }, { once: true });

  imagePreview.appendChild(image);
}


productImageUrl.addEventListener("input", () => {
  showImagePreview(productImageUrl.value);
});


// ========================================
// LOGIN
// ========================================

loginForm.addEventListener("submit", async event => {
  event.preventDefault();

  const email = document.getElementById("adminEmail").value.trim();
  const password = document.getElementById("adminPassword").value;

  loginMessage.textContent = "Signing in...";

  try {
    const result = await signInWithEmailAndPassword(
      auth,
      email,
      password
    );

    if (result.user.uid !== ADMIN_UID) {
      await signOut(auth);

      loginMessage.textContent =
        "Access denied. This account is not an authorised administrator.";
    }

  } catch (error) {
    console.error("Login error:", error);
    loginMessage.textContent =
      "Login failed. Check your email and password.";
  }
});


// ========================================
// PASSWORD RESET
// ========================================

forgotPassword.addEventListener("click", () => {
  const email = document.getElementById("adminEmail").value.trim();

  if (!email) {
    loginMessage.textContent =
      "Please enter your administrator email first.";
    return;
  }

  resetEmail.value = email;
  loginView.hidden = true;
  resetView.hidden = false;

  loginMessage.textContent = "";
  resetMessage.textContent = "";
});


resetForm.addEventListener("submit", async event => {
  event.preventDefault();

  resetMessage.textContent = "Sending password reset email...";

  try {
    await sendPasswordResetEmail(auth, resetEmail.value.trim());

    resetMessage.textContent =
      "If an account exists for this email, a reset link will be sent. Check your inbox and spam folder.";

  } catch (error) {
    console.error("Password reset error:", error);

    resetMessage.textContent =
      "Could not send reset email. Please check the email and try again.";
  }
});


backToLogin.addEventListener("click", () => {
  resetView.hidden = true;
  loginView.hidden = false;
  resetMessage.textContent = "";
});


// ========================================
// LOGOUT
// ========================================

logoutBtn.addEventListener("click", async () => {
  if (!checkAdmin()) return;

  if (!confirm("Are you sure you want to log out?")) return;

  try {
    await signOut(auth);
    cancelEdit();
    loginForm.reset();

  } catch (error) {
    console.error("Logout error:", error);
    alert("Logout failed. Please try again.");
  }
});


// ========================================
// HTML ESCAPING
// ========================================

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[character]);
}


// ========================================
// PRICE
// ========================================

function getProductPrice(product) {
  const sale = Number(product.salePrice || 0);

  if (sale > 0) return sale;

  return Number(product.sellingPrice ?? product.price ?? 0);
}


// ========================================
// LOAD PRODUCTS
// ========================================

async function loadProducts() {
  if (!checkAdmin()) return;

  try {
    const snapshot = await getDocs(
      query(collection(db, "Products"), orderBy("name"))
    );

    if (!checkAdmin()) return;

    products = snapshot.docs.map(item => ({
      id: item.id,
      ...item.data()
    }));

    renderInventory();
    updateDashboard();

  } catch (error) {
    console.error("Product loading error:", error);

    inventoryTable.innerHTML = `
      <tr>
        <td colspan="7">Unable to load products. Check Firebase permissions.</td>
      </tr>
    `;
  }
}


// ========================================
// INVENTORY
// ========================================

function renderInventory() {
  const search = inventorySearch.value.trim().toLowerCase();

  const filtered = products.filter(product =>
    (product.name || "").toLowerCase().includes(search) ||
    (product.sku || "").toLowerCase().includes(search)
  );

  if (!filtered.length) {
    inventoryTable.innerHTML = `
      <tr><td colspan="7">No products found.</td></tr>
    `;
    return;
  }

  inventoryTable.innerHTML = filtered.map(product => {
    const stock = Number(product.stockQuantity || 0);
    const threshold = Number(product.lowStockLevel || 5);

    let status = "In Stock";
    let statusClass = "in-stock";

    if (stock === 0) {
      status = "Out of Stock";
      statusClass = "out-of-stock";
    } else if (stock <= threshold) {
      status = "Low Stock";
      statusClass = "low-stock";
    }

    return `
      <tr>
        <td>${escapeHTML(product.name)}</td>
        <td>${escapeHTML(product.sku)}</td>
        <td>${escapeHTML(product.category)}</td>
        <td>$${getProductPrice(product).toFixed(2)}</td>
        <td>${stock}</td>
        <td><span class="status ${statusClass}">${status}</span></td>
        <td>
          <button
            type="button"
            class="table-action"
            data-edit="${escapeHTML(product.id)}"
          >Edit</button>

          <button
            type="button"
            class="table-action"
            data-delete="${escapeHTML(product.id)}"
          >Delete</button>
        </td>
      </tr>
    `;
  }).join("");
}


inventorySearch.addEventListener("input", renderInventory);


// ========================================
// DASHBOARD STATISTICS
// ========================================

function updateDashboard() {
  document.getElementById("totalProducts").textContent =
    products.length;

  document.getElementById("inStock").textContent =
    products.filter(product =>
      Number(product.stockQuantity) >
      Number(product.lowStockLevel || 5)
    ).length;

  document.getElementById("lowStock").textContent =
    products.filter(product =>
      Number(product.stockQuantity) > 0 &&
      Number(product.stockQuantity) <=
      Number(product.lowStockLevel || 5)
    ).length;

  document.getElementById("outOfStock").textContent =
    products.filter(product =>
      Number(product.stockQuantity) === 0
    ).length;
}


// ========================================
// PRODUCT FORM DATA
// ========================================

function getProductFormData() {
  return {
    name: document.getElementById("productName").value.trim(),

    sku: document.getElementById("productSku").value.trim(),

    category: document.getElementById("productCategory").value,

    brand: document.getElementById("productBrand").value.trim(),

    buyingCost: Number(
      document.getElementById("buyingCost").value || 0
    ),

    sellingPrice: Number(
      document.getElementById("sellingPrice").value
    ),

    salePrice: Number(
      document.getElementById("salePrice").value || 0
    ),

    stockQuantity: Number(
      document.getElementById("stockQuantity").value
    ),

    lowStockLevel: Number(
      document.getElementById("lowStockLevel").value || 5
    ),

    weightLb: Number(
      document.getElementById("productWeightLb").value || 0
    ),

    description: document.getElementById("productDescription").value.trim(),

    imageUrl: productImageUrl.value.trim()
  };
}


// ========================================
// RESET FORM
// ========================================

function cancelEdit() {
  editingProductId = null;

  productForm.reset();

  productImageUrl.value = "";
  showImagePreview("");

  cancelEditButton.hidden = true;

  productForm.querySelector('[type="submit"]').textContent =
    "SAVE PRODUCT";

  document.querySelector(
    "#add-product .panel-heading h2"
  ).textContent = "Add New Product";

  formMessage.textContent = "";
}


cancelEditButton.addEventListener("click", cancelEdit);


// ========================================
// ADD OR UPDATE PRODUCT
// ========================================

productForm.addEventListener("submit", async event => {
  event.preventDefault();

  if (!checkAdmin()) {
    formMessage.textContent = "Administrator access required.";
    return;
  }

  const product = getProductFormData();

  if (
    !product.name ||
    !product.sku ||
    !product.category ||
    !Number.isFinite(product.sellingPrice) ||
    product.sellingPrice < 0 ||
    !Number.isFinite(product.stockQuantity) ||
    product.stockQuantity < 0
  ) {
    formMessage.textContent =
      "Please check the required fields and enter valid values.";
    return;
  }

  const duplicate = products.some(item =>
    item.sku?.toLowerCase() === product.sku.toLowerCase() &&
    item.id !== editingProductId
  );

  if (duplicate) {
    formMessage.textContent =
      "This SKU already exists. Please use a unique SKU.";
    return;
  }

  const saveButton = productForm.querySelector('[type="submit"]');

  saveButton.disabled = true;
  formMessage.textContent = "Saving product...";

  try {
    if (editingProductId) {

      await updateDoc(
        doc(db, "Products", editingProductId),
        product
      );

      formMessage.textContent = "Product updated successfully!";

    } else {

      await addDoc(
        collection(db, "Products"),
        {
          ...product,
          isActive: true,
          createdAt: new Date()
        }
      );

      formMessage.textContent = "Product added successfully!";
    }

    cancelEditButton.hidden = true;
    editingProductId = null;

    productForm.reset();
    productImageUrl.value = "";
    showImagePreview("");

    saveButton.textContent = "SAVE PRODUCT";

    document.querySelector(
      "#add-product .panel-heading h2"
    ).textContent = "Add New Product";

    await loadProducts();

  } catch (error) {
    console.error("Product save error:", error);

    formMessage.textContent =
      "Could not save product. Please check Firebase permissions.";
  } finally {
    saveButton.disabled = false;
  }
});


// ========================================
// EDIT PRODUCT
// ========================================

function editProduct(productId) {
  const product = products.find(item => item.id === productId);

  if (!product) {
    alert("Product not found.");
    return;
  }

  editingProductId = productId;

  document.getElementById("productName").value =
    product.name || "";

  document.getElementById("productSku").value =
    product.sku || "";

  document.getElementById("productCategory").value =
    product.category || "";

  document.getElementById("productBrand").value =
    product.brand || "";

  document.getElementById("buyingCost").value =
    product.buyingCost ?? "";

  document.getElementById("sellingPrice").value =
    product.sellingPrice ?? product.price ?? "";

  document.getElementById("salePrice").value =
    product.salePrice || "";

  document.getElementById("stockQuantity").value =
    product.stockQuantity ?? 0;

  document.getElementById("lowStockLevel").value =
    product.lowStockLevel ?? 5;

  document.getElementById("productWeightLb").value =
    product.weightLb ?? product.weight ?? "";

  document.getElementById("productDescription").value =
    product.description || "";

  productImageUrl.value = product.imageUrl || "";

  showImagePreview(product.imageUrl || "");

  document.querySelector(
    "#add-product .panel-heading h2"
  ).textContent = "Edit Product";

  productForm.querySelector('[type="submit"]').textContent =
    "UPDATE PRODUCT";

  cancelEditButton.hidden = false;

  formMessage.textContent = `Editing: ${product.name}`;

  document.getElementById("add-product").scrollIntoView({
    behavior: "smooth",
    block: "start"
  });
}


// ========================================
// DELETE PRODUCT
// ========================================

inventoryTable.addEventListener("click", async event => {
  const button = event.target.closest("button");

  if (!button || !checkAdmin()) return;

  const editId = button.dataset.edit;
  const deleteId = button.dataset.delete;

  if (editId) {
    editProduct(editId);
    return;
  }

  if (deleteId) {
    if (!confirm("Are you sure you want to delete this product?")) {
      return;
    }

    try {
      await deleteDoc(doc(db, "Products", deleteId));

      if (editingProductId === deleteId) {
        cancelEdit();
      }

      await loadProducts();

    } catch (error) {
      console.error("Delete error:", error);
      alert("Could not delete product.");
    }
  }
});


// ========================================
// FIREBASE AUTHENTICATION
// ========================================

onAuthStateChanged(auth, async user => {
  if (user && user.uid === ADMIN_UID) {

    updatePageAccess(true);

    loginMessage.textContent = "";

    await loadProducts();

  } else {

    updatePageAccess(false);

    products = [];

    cancelEdit();

    inventoryTable.innerHTML = `
      <tr><td colspan="7">Your products will appear here.</td></tr>
    `;

    updateDashboard();

    if (user) {
      loginMessage.textContent =
        "Access denied. Use the authorised administrator account.";

      await signOut(auth);
    }
  }
});
