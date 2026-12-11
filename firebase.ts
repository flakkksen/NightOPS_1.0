// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from "firebase/firestore";

// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyDt9hFLQY6YbXyRfANpyOXoPHJSuqeTjw4",
  authDomain: "nightopsevent.firebaseapp.com",
  projectId: "nightopsevent",
  storageBucket: "nightopsevent.firebasestorage.app",
  messagingSenderId: "190192968996",
  appId: "1:190192968996:web:c6538c39cf9a8b26ee7fb1",
  measurementId: "G-RDMVCLQPJS"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
// Analytics removed to fix ReferenceError as it was not imported
// Persistent local cache: the door keeps working (and queues check-ins) when the venue Wi-Fi drops.
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
});
