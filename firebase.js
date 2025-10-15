// firebase.js  (NO <script> tags aquí)
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

export const firebaseConfig = {
  apiKey: "AIzaSyCTtl_5nocOsvVc2aY773g5QOzxQfOCtew",
  authDomain: "saintlattepos.firebaseapp.com",
  projectId: "saintlattepos",
  storageBucket: "saintlattepos.firebasestorage.app",
  messagingSenderId: "1057447184713",
  appId: "1:1057447184713:web:f109a5f4b756c4528d7298",
  measurementId: "G-MN0MBEXBBQ"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
// (opcional) exporta app si lo necesitas en otros módulos
export { app };
