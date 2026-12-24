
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
// ADMINISTRATOR SETTINGS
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
const productImage = document.getElementById("productImage");
const imagePreview = document.getElementById("imagePreview");

let products = [];
let imagePreviewUrl = null;

// ========================================
// ADMIN ACCESS CONTROL
// ========================================

function checkAdmin() {
  return (
    auth.currentUser &&
    auth.currentUser.uid === ADMIN_UID
  );
}

function updatePageAccess(isAdmin) {

  adminMain.classList.toggle("is-authenticated", isAdmin);

  loginSection.hidden = isAdmin;

  logoutBtn.hidden = !isAdmin;

}

// ========================================
// ADMIN LOGIN
// ========================================

loginForm.addEventListener("submit", async (event) => {

  event.preventDefault();

  const email = document
    .getElementById("adminEmail")
    .value.trim();

  const password = document
    .getElementById("adminPassword")
    .value;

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

      return;
    }

    loginMessage.textContent = "Login successful.";

  } catch (error) {

    console.error("Login error:", error);

    loginMessage.textContent =
      "Login failed. Check your email and password.";

  }

});

// ========================================
// FORGOT PASSWORD
// ========================================

forgotPassword.addEventListener("click", () => {

  const email = document
    .getElementById("adminEmail")
    .value.trim();

  if (!email) {

    loginMessage.textContent =
      "Please enter your administrator email first.";

    document.getElementById("adminEmail").focus();

    return;
  }

  resetEmail.value = email;

  loginView.hidden = true;
  resetView.hidden = false;

  loginMessage.textContent = "";
  resetMessage.textContent = "";

});

// ========================================
// SEND PASSWORD RESET EMAIL
// ========================================

resetForm.addEventListener("submit", async (event) => {

  event.preventDefault();

  const email = resetEmail.value.trim();

  resetMessage.textContent =
    "Sending password reset email...";

  try {

    await sendPasswordResetEmail(auth, email);

    resetMessage.textContent =
      "If an account exists for this email, a password reset link will be sent. Check your inbox and spam folder.";

  } catch (error) {

    console.error("Password reset error:", error);

    if (error.code === "auth/invalid-email") {

      resetMessage.textContent =
        "Please enter a valid email address.";

    } else if (error.code === "auth/too-many-requests") {

      resetMessage.textContent =
        "Too many attempts. Please try again later.";

    } else {

      resetMessage.textContent =
        "Could not send reset email. Please try again.";

    }

  }

});

// ========================================
// BACK TO LOGIN
// ========================================

backToLogin.addEventListener("click", () => {

  resetView.hidden = true;
  loginView.hidden = false;

  resetMessage.textContent = "";
  loginMessage.textContent = "";

});

// ========================================
// ADMIN LOGOUT
// ========================================

logoutBtn.addEventListener("click", async () => {

  if (!checkAdmin()) {

    alert("You are not authorised to perform this action.");

    return;
  }

  const confirmed = confirm(
    "Are you sure you want to log out of the admin dashboard?"
  );

  if (!confirmed) return;

  logoutBtn.disabled = true;
  logoutBtn.textContent = "Logging out...";

  try {

    await signOut(auth);

    products = [];

    productForm.reset();

    inventorySearch.value = "";

    imagePreview.textContent =
      "Product image preview will appear here.";

    if (imagePreviewUrl) {
      URL.revokeObjectURL(imagePreviewUrl);
      imagePreviewUrl = null;
    }

    loginForm.reset();

    loginMessage.textContent =
      "You have successfully logged out.";

  } catch (error) {

    console.error("Logout error:", error);

    alert("Logout failed. Please try again.");

  } finally {

    logoutBtn.disabled = false;
    logoutBtn.innerHTML = "<span>↪</span> Logout";

  }

});

// ========================================
// PRODUCT IMAGE PREVIEW
// ========================================

productImage.addEventListener("change", () => {

  const file = productImage.files[0];

  if (imagePreviewUrl) {
    URL.revokeObjectURL(imagePreviewUrl);
    imagePreviewUrl = null;
  }

  if (!file) {

    imagePreview.textContent =
      "Product image preview will appear here.";

    return;
  }

  if (!file.type.startsWith("image/")) {

    imagePreview.textContent =
      "Please select a valid image file.";

    productImage.value = "";

    return;
  }

  imagePreviewUrl = URL.createObjectURL(file);

  imagePreview.innerHTML = `
    <img
      src="${imagePreviewUrl}"
      alt="Product preview"
      style="
        max-width:180px;
        max-height:180px;
        object-fit:contain;
      "
    >
  `;

});

// ========================================
// LOAD PRODUCTS FROM FIRESTORE
// ========================================

async function loadProducts() {

  if (!checkAdmin()) return;

  try {

    const snapshot = await getDocs(
      query(
        collection(db, "Products"),
        orderBy("name")
      )
    );

    if (!checkAdmin()) return;

    products = snapshot.docs.map(item => ({
      id: item.id,
      ...item.data()
    }));

    renderInventory();

    updateDashboard();

  } catch (error) {

    console.error("Could not load products:", error);

    inventoryTable.innerHTML = `
      <tr>
        <td colspan="7">
          Unable to load products. Check Firebase connection and permissions.
        </td>
      </tr>
    `;

  }

}

// ========================================
// DISPLAY PRODUCT INVENTORY
// ========================================

function renderInventory() {

  const search = inventorySearch.value.toLowerCase();

  const filtered = products.filter(product =>

    (product.name || "").toLowerCase().includes(search) ||

    (product.sku || "").toLowerCase().includes(search)

  );

  if (!filtered.length) {

    inventoryTable.innerHTML = `
      <tr>
        <td colspan="7">No products found.</td>
      </tr>
    `;

    return;
  }

  inventoryTable.innerHTML = filtered.map(product => {

    const stock = Number(product.stockQuantity || 0);

    const threshold = Number(product.lowStockLevel || 5);

    let status = "In Stock";

    if (stock === 0) {

      status = "Out of Stock";

    } else if (stock <= threshold) {

      status = "Low Stock";

    }

    const price = Number(product.salePrice) > 0
      ? Number(product.salePrice)
      : Number(product.sellingPrice || product.price || 0);

    return `
      <tr>

        <td>${escapeHTML(product.name || "")}</td>

        <td>${escapeHTML(product.sku || "")}</td>

        <td>${escapeHTML(product.category || "")}</td>

        <td>$${price.toFixed(2)}</td>

        <td>${stock}</td>

        <td>${status}</td>

        <td>

          <button
            type="button"
            class="table-action"
            data-edit="${product.id}"
          >
            Edit
          </button>

          <button
            type="button"
            class="table-action"
            data-delete="${product.id}"
          >
            Delete
          </button>

        </td>

      </tr>
    `;

  }).join("");

}

// ========================================
// PROTECT DISPLAYED TEXT
// ========================================

function escapeHTML(value) {

  return String(value).replace(/[&<>"']/g, character => ({

    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"

  })[character]);

}

// ========================================
// UPDATE DASHBOARD STATISTICS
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
// SAVE NEW PRODUCT
// ========================================

productForm.addEventListener("submit", async (event) => {

  event.preventDefault();

  if (!checkAdmin()) {

    formMessage.textContent =
      "Access denied. Please sign in as administrator.";

    return;
  }

  const sku = document
    .getElementById("productSku")
    .value.trim();

  const duplicateSku = products.some(product =>

    product.sku?.toLowerCase() === sku.toLowerCase()

  );

  if (duplicateSku) {

    formMessage.textContent =
      "This SKU already exists. Please use a unique SKU.";

    return;
  }

  const product = {

    name: document.getElementById("productName").value.trim(),

    sku,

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

    description: document
      .getElementById("productDescription")
      .value.trim(),

    isActive: true,

    createdAt: new Date()

  };

  try {

    await addDoc(
      collection(db, "Products"),
      product
    );

    formMessage.textContent =
      "Product saved successfully!";

    productForm.reset();

    if (imagePreviewUrl) {
      URL.revokeObjectURL(imagePreviewUrl);
      imagePreviewUrl = null;
    }

    imagePreview.textContent =
      "Product image preview will appear here.";

    await loadProducts();

  } catch (error) {

    console.error("Save product error:", error);

    formMessage.textContent =
      "Could not save product. Check Firebase connection and permissions.";

  }

});

// ========================================
// SEARCH INVENTORY
// ========================================

inventorySearch.addEventListener("input", renderInventory);

// ========================================
// EDIT AND DELETE PRODUCTS
// ========================================

inventoryTable.addEventListener("click", async (event) => {

  const button = event.target.closest("button");

  if (!button) return;

  if (!checkAdmin()) {

    alert("You are not authorised to manage products.");

    return;
  }

  const editId = button.dataset.edit;

  const deleteId = button.dataset.delete;

  // EDIT PRODUCT PRICE

  if (editId) {

    const product = products.find(item => item.id === editId);

    if (!product) return;

    const newPrice = prompt(
      "Enter new selling price:",
      product.sellingPrice
    );

    if (newPrice === null) return;

    const price = Number(newPrice);

    if (!Number.isFinite(price) || price < 0) {

      alert("Please enter a valid price.");

      return;
    }

    try {

      await updateDoc(
        doc(db, "Products", editId),
        {
          sellingPrice: price
        }
      );

      await loadProducts();

    } catch (error) {

      console.error("Update error:", error);

      alert("Could not update product.");

    }

  }

  // DELETE PRODUCT

  if (deleteId) {

    const confirmed = confirm(
      "Are you sure you want to delete this product?"
    );

    if (!confirmed) return;

    try {

      await deleteDoc(
        doc(db, "Products", deleteId)
      );

      await loadProducts();

    } catch (error) {

      console.error("Delete error:", error);

      alert("Could not delete product.");

    }

  }

});

// ========================================
// FIREBASE AUTHENTICATION STATUS
// ========================================

onAuthStateChanged(auth, async (user) => {

  if (user && user.uid === ADMIN_UID) {

    updatePageAccess(true);

    loginMessage.textContent = "";

    await loadProducts();

  } else {

    updatePageAccess(false);

    products = [];

    inventoryTable.innerHTML = `
      <tr>
        <td colspan="7">Your products will appear here.</td>
      </tr>
    `;

    updateDashboard();

    if (user) {

      loginMessage.textContent =
        "Access denied. Use the authorised administrator account.";

      await signOut(auth);

    }

  }

});
