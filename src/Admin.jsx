import React, { useState, useEffect } from 'react';
import { db, auth } from './firebase';
import { collection, getDocs, addDoc, deleteDoc, doc, writeBatch, query, orderBy } from 'firebase/firestore';
import { signInWithEmailAndPassword, onAuthStateChanged, signOut } from 'firebase/auth';

export default function Admin() {
    const [user, setUser] = useState(null);
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [view, setView] = useState('questions');
    const [questions, setQuestions] = useState([]);
    const [results, setResults] = useState([]);
    const [bulkJson, setBulkJson] = useState('');
    const [newQ, setNewQ] = useState({ question: '', answer: '', category: '', options: ['', '', ''] });

    useEffect(() => {
        const unsub = onAuthStateChanged(auth, (u) => setUser(u));
        return () => unsub();
    }, []);

    useEffect(() => {
        if (user) {
            fetchQuestions();
            fetchResults();
        }
    }, [user]);

    const fetchQuestions = async () => {
        const q = query(collection(db, 'questions'), orderBy('numb', 'desc'));
        const snap = await getDocs(q);
        setQuestions(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    };

    const fetchResults = async () => {
        const snap = await getDocs(collection(db, 'results'));
        setResults(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    };

    const handleLogin = async (e) => {
        e.preventDefault();
        try {
            await signInWithEmailAndPassword(auth, email, password);
        } catch (error) {
            console.error('Auth login error:', error);
            alert(error.message || "Xato!");
        }
    };

    const handleAddQuestion = async (e) => {
        e.preventDefault();
        await addDoc(collection(db, 'questions'), { ...newQ, numb: questions.length + 1 });
        setNewQ({ question: '', answer: '', category: '', options: ['', '', ''] });
        fetchQuestions();
    };

    const handleDelete = async (id) => {
        if (confirm("O'chirish?")) {
            await deleteDoc(doc(db, 'questions', id));
            fetchQuestions();
        }
    };

    const handleBulkUpload = async () => {
        try {
            const data = JSON.parse(bulkJson);
            const batch = writeBatch(db);
            data.forEach(q => {
                const d = doc(collection(db, 'questions'));
                batch.set(d, q);
            });
            await batch.commit();
            alert("Tayyor!");
            setBulkJson('');
            fetchQuestions();
        } catch {
            alert("JSON xato!");
        }
    };

    if (!user) {
        return (
            <div className="min-h-screen bg-[#0f172a] flex items-center justify-center p-4">
                <form onSubmit={handleLogin} className="bg-white p-8 rounded-lg shadow-xl w-full max-w-md">
                    <h2 className="text-2xl font-bold mb-6 text-center">HEMIS Admin Panel</h2>
                    <input type="email" placeholder="Email" className="w-full mb-4 p-3 border rounded" onChange={e => setEmail(e.target.value)} />
                    <input type="password" placeholder="Parol" className="w-full mb-6 p-3 border rounded" onChange={e => setPassword(e.target.value)} />
                    <button className="w-full bg-blue-600 text-white p-3 rounded font-bold">KIRISH</button>
                </form>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-gray-100 flex">
            <aside className="w-64 bg-[#1e293b] text-white p-6 space-y-4">
                <h1 className="font-bold text-xl border-b pb-4 border-gray-700">HEMIS Boshqaruv</h1>
                <button onClick={() => setView('questions')} className={`w-full text-left p-2 rounded ${view === 'questions' ? 'bg-blue-600' : ''}`}>Savollar</button>
                <button onClick={() => setView('results')} className={`w-full text-left p-2 rounded ${view === 'results' ? 'bg-blue-600' : ''}`}>Natijalar</button>
                <button onClick={() => setView('upload')} className={`w-full text-left p-2 rounded ${view === 'upload' ? 'bg-blue-600' : ''}`}>Massaviy yuklash</button>
                <button onClick={() => signOut(auth)} className="w-full text-left p-2 text-red-400 mt-10">Chiqish</button>
            </aside>

            <main className="flex-1 p-10 overflow-y-auto">
                {view === 'questions' && (
                    <div className="space-y-6">
                        <form onSubmit={handleAddQuestion} className="bg-white p-6 rounded shadow grid grid-cols-2 gap-4">
                            <input type="text" placeholder="Savol" className="col-span-2 border p-2" value={newQ.question} onChange={e => setNewQ({ ...newQ, question: e.target.value })} />
                            <input type="text" placeholder="To'g'ri javob" className="border p-2" value={newQ.answer} onChange={e => setNewQ({ ...newQ, answer: e.target.value })} />
                            <input type="text" placeholder="Kategoriya" className="border p-2" value={newQ.category} onChange={e => setNewQ({ ...newQ, category: e.target.value })} />
                            <button className="col-span-2 bg-emerald-500 text-white p-2 rounded font-bold">SAQLASH</button>
                        </form>

                        <div className="bg-white rounded shadow overflow-hidden">
                            <table className="w-full text-left">
                                <thead className="bg-gray-50 border-b">
                                    <tr><th className="p-4">Savol</th><th className="p-4">Kategoriya</th><th className="p-4">Amallar</th></tr>
                                </thead>
                                <tbody>
                                    {questions.map(q => (
                                        <tr key={q.id} className="border-b">
                                            <td className="p-4 text-sm">{q.question}</td>
                                            <td className="p-4">{q.category}</td>
                                            <td className="p-4"><button onClick={() => handleDelete(q.id)} className="text-red-500">O'chirish</button></td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}

                {view === 'results' && (
                    <div className="bg-white rounded shadow overflow-hidden">
                        <table className="w-full text-left">
                            <thead className="bg-gray-50 border-b">
                                <tr><th className="p-4">Talaba</th><th className="p-4">Guruh</th><th className="p-4">Ball</th><th className="p-4">Baho</th></tr>
                            </thead>
                            <tbody>
                                {results.map(r => (
                                    <tr key={r.id} className="border-b">
                                        <td className="p-4">{r.student_name}</td>
                                        <td className="p-4">{r.student_group}</td>
                                        <td className="p-4 font-bold text-blue-600">{r.weighted_percentage}%</td>
                                        <td className="p-4 font-bold text-emerald-600">{r.weighted_grade}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}

                {view === 'upload' && (
                    <div className="bg-white p-8 rounded shadow space-y-4">
                        <h2 className="text-xl font-bold">JSON formatda yuklash</h2>
                        <textarea className="w-full h-96 border p-4 font-mono text-sm bg-gray-50" placeholder='[{ "numb": 1, "question": "...", "answer": "...", "options": [...], "category": "..." }]' value={bulkJson} onChange={e => setBulkJson(e.target.value)} />
                        <button onClick={handleBulkUpload} className="bg-blue-600 text-white px-6 py-3 rounded font-bold">BAZAGA YUBORISH</button>
                    </div>
                )}
            </main>
        </div>
    );
}