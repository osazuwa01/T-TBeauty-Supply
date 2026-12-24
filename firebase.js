
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";

import { getFirestore } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

import { getAuth } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";

const firebaseConfig = {
  apiKey: "AIzaSyC5xYip1zAZBoIEQql-VyiYkeBO5mD7QRM",
  authDomain: "tandt-beauty-supply.firebaseapp.com",
  projectId: "tandt-beauty-supply",
  storageBucket: "tandt-beauty-supply.firebasestorage.app",
  messagingSenderId: "102398567410",
  appId: "1:102398567410:web:d2c4aa99a4e1ea68ac016b",
  measurementId: "G-9T2ZX270NJ"
};

const app = initializeApp(firebaseConfig);

export const db = getFirestore(app);
export const auth = getAuth(app);
