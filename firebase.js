<script type="module">
  // Import the functions you need from the SDKs you need
  import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
  import { getAnalytics } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-analytics.js";
  // TODO: Add SDKs for Firebase products that you want to use
  // https://firebase.google.com/docs/web/setup#available-libraries

  // Your web app's Firebase configuration
  // For Firebase JS SDK v7.20.0 and later, measurementId is optional
  const firebaseConfig = {
    apiKey: "AIzaSyC5xYip1zAZBoIEQql-VyiYkeBO5mD7QRM",
    authDomain: "tandt-beauty-supply.firebaseapp.com",
    projectId: "tandt-beauty-supply",
    storageBucket: "tandt-beauty-supply.firebasestorage.app",
    messagingSenderId: "102398567410",
    appId: "1:102398567410:web:d2c4aa99a4e1ea68ac016b",
    measurementId: "G-9T2ZX270NJ"
  };

  // Initialize Firebase
  const app = initializeApp(firebaseConfig);
  const analytics = getAnalytics(app);
</script>