
import { db, auth } from "./firebase.js";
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

const ADMIN_UID = "jJaQiGZzqgOMzXXVaOe6iBBUifk2";

const productForm = document.getElementById("productForm");
const inventoryTable = document.getElementById("inventoryTable");
const inventorySearch = document.getElementById("inventorySearch");
const formMessage = document.getElementById("formMessage");
const productImage = document.getElementById("productImage");
const imagePreview = document.getElementById("imagePreview");

let products = [];

// Only the authorised Firebase account can manage products.
function checkAdmin() {
  return auth.currentUser && auth.currentUser.uid === ADMIN_UID;
}

// Show image preview before saving.
productImage?.addEventListener("change", () => {
  const file = productImage.files[0];

  if (!file) {
    imagePreview.textContent = "Product image preview will appear here.";
    return;
  }

  const imageUrl = URL.createObjectURL(file);

  imagePreview.innerHTML = `
    <img src="${imageUrl}" alt="Product preview"
      style="max-width:180px; max-height:180px; object-fit:contain;">
  `;
});

// Load products from Firestore.
async function loadProducts() {
  try {
    const snapshot = await getDocs(
      query(collection(db, "Products"), orderBy("name"))
    );

    products = snapshot.docs.map(item => ({
      id: item.id,
      ...item.data()
    }));

    renderInventory();
    updateDashboard();

  } catch (error) {
    console.error("Could not load products:", error);
    inventoryTable.innerHTML =
      `<tr><td colspan="7">Unable to load products. Check your Firebase rules and connection.</td></tr>`;
  }
}

// Display inventory.
function renderInventory() {
  const search = inventorySearch.value.toLowerCase();

  const filtered = products.filter(product =>
    (product.name || "").toLowerCase().includes(search) ||
    (product.sku || "").toLowerCase().includes(search)
  );

  if (!filtered.length) {
    inventoryTable.innerHTML =
      `<tr><td colspan="7">No products found.</td></tr>`;
    return;
  }

  inventoryTable.innerHTML = filtered.map(product => {
    const stock = Number(product.stockQuantity || 0);
    const threshold = Number(product.lowStockLevel || 5);

    let status = "In Stock";

    if (stock === 0) status = "Out of Stock";
    else if (stock <= threshold) status = "Low Stock";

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
          <button type="button" data-edit="${product.id}">Edit</button>
          <button type="button" data-delete="${product.id}">Delete</button>
        </td>
      </tr>
    `;
  }).join("");
}

// Keep product information safe when displaying text.
function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[character]);
}

// Update dashboard figures.
function updateDashboard() {
  document.getElementById("totalProducts").textContent = products.length;

  document.getElementById("inStock").textContent =
    products.filter(p => Number(p.stockQuantity) > Number(p.lowStockLevel || 5)).length;

  document.getElementById("lowStock").textContent =
    products.filter(p =>
      Number(p.stockQuantity) > 0 &&
      Number(p.stockQuantity) <= Number(p.lowStockLevel || 5)
    ).length;

  document.getElementById("outOfStock").textContent =
    products.filter(p => Number(p.stockQuantity) === 0).length;
}

// Save a new product.
productForm.addEventListener("submit", async event => {
  event.preventDefault();

  if (!checkAdmin()) {
    formMessage.textContent = "Access denied. Sign in with the authorised admin account.";
    return;
  }

  const sku = document.getElementById("productSku").value.trim();

  if (products.some(p => p.sku?.toLowerCase() === sku.toLowerCase())) {
    formMessage.textContent = "This SKU already exists. Please use a unique SKU.";
    return;
  }

  const product = {
    name: document.getElementById("productName").value.trim(),
    sku,
    category: document.getElementById("productCategory").value,
    brand: document.getElementById("productBrand").value.trim(),
    buyingCost: Number(document.getElementById("buyingCost").value || 0),
    sellingPrice: Number(document.getElementById("sellingPrice").value),
    salePrice: Number(document.getElementById("salePrice").value || 0),
    stockQuantity: Number(document.getElementById("stockQuantity").value),
    lowStockLevel: Number(document.getElementById("lowStockLevel").value || 5),
    description: document.getElementById("productDescription").value.trim(),
    isActive: true,
    createdAt: new Date()
  };

  try {
    await addDoc(collection(db, "Products"), product);

    formMessage.textContent = "Product saved successfully!";
    productForm.reset();
    imagePreview.textContent = "Product image preview will appear here.";

    await loadProducts();

  } catch (error) {
    console.error(error);
    formMessage.textContent = "Could not save product. Please check your Firebase connection.";
  }
});

// Search inventory.
inventorySearch.addEventListener("input", renderInventory);

// Edit or delete products.
inventoryTable.addEventListener("click", async event => {
  if (!checkAdmin()) {
    alert("You are not authorised to manage products.");
    return;
  }

  const editId = event.target.dataset.edit;
  const deleteId = event.target.dataset.delete;

  if (editId) {
    const product = products.find(p => p.id === editId);
    if (!product) return;

    const newPrice = prompt("Enter new selling price:", product.sellingPrice);

    if (newPrice === null) return;

    const price = Number(newPrice);

    if (!Number.isFinite(price) || price < 0) {
      alert("Please enter a valid price.");
      return;
    }

    await updateDoc(doc(db, "Products", editId), {
      sellingPrice: price
    });

    await loadProducts();
  }

  if (deleteId) {
    if (!confirm("Are you sure you want to delete this product?")) return;

    await deleteDoc(doc(db, "Products", deleteId));
    await loadProducts();
  }
});

// Start only after Firebase confirms the signed-in user.
auth.onAuthStateChanged(user => {
  if (user && user.uid === ADMIN_UID) {
    loadProducts();
  } else {
    inventoryTable.innerHTML =
      `<tr><td colspan="7">Please sign in with the authorised administrator account.</td></tr>`;
  }
});
