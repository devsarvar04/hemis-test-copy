import { initializeApp } from "firebase/app";
import {
    initializeFirestore,
    persistentLocalCache,
    persistentMultipleTabManager,
    collection,
    addDoc
} from "firebase/firestore";

const firebaseConfig = {
    apiKey: "AIzaSyBL8v5qdU8wV_8Q07uaQwhje02_EFpsqQU",
    authDomain: "hemis-test-copy-2026.firebaseapp.com",
    projectId: "hemis-test-copy-2026",
    storageBucket: "hemis-test-copy-2026.firebasestorage.app",
    messagingSenderId: "162248545457",
    appId: "1:162248545457:web:7c87cebe3745e1c3b3be90",
    measurementId: "G-SKFFMG5CNW"
};

const app = initializeApp(firebaseConfig);

const db = initializeFirestore(app, {
    localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager()
    })
});

export const sendResultToFirebase = async (resultData) => {
    try {
        const docRef = await addDoc(collection(db, "exam_results"), {
            ...resultData,
            timestamp: new Date().toISOString()
        });
        console.log("Natija muvaffaqiyatli saqlandi. ID:", docRef.id);
        return true;
    } catch (error) {
        console.error("Firebase-ga yozishda xatolik:", error);
        return false;
    }
};