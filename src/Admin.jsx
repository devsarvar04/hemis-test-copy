import { useState, useEffect } from 'react';
import { db, auth } from './firebase';
import { collection, getDocs, addDoc, deleteDoc, doc, writeBatch, query, orderBy } from 'firebase/firestore';
import { signInWithEmailAndPassword, onAuthStateChanged, signOut } from 'firebase/auth';
import { digitalQuestions } from './digitalQuestions';

export default function Admin() {
    const [user, setUser] = useState(null);
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [view, setView] = useState('questions');
    const [questions, setQuestions] = useState([]);
    const [results, setResults] = useState([]);
    const [bulkJson, setBulkJson] = useState('');
    const [newQ, setNewQ] = useState({ question: '', answer: '', category: '', options: ['', '', ''] });

    const getFirebaseErrorMessage = (error) => {
        const code = error?.code ? `${error.code}: ` : '';
        return `${code}${error?.message || "Noma'lum Firebase xatosi"}`;
    };

    const fetchQuestions = async () => {
        const q = query(collection(db, 'questions'), orderBy('numb', 'desc'));
        const snap = await getDocs(q);
        setQuestions(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    };

    const fetchResults = async () => {
        const snap = await getDocs(collection(db, 'results'));
        setResults(snap.docs.map(d => ({ id: d.id, ...d.data() })));
    };

    useEffect(() => {
        const unsub = onAuthStateChanged(auth, (u) => setUser(u));
        return () => unsub();
    }, []);

    useEffect(() => {
        if (!user) return;
        (async () => {
            try {
                await fetchQuestions();
                await fetchResults();
            } catch (err) {
                console.error('Error loading admin data:', err);
            }
        })();
    }, [user]);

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
        try {
            await addDoc(collection(db, 'questions'), { ...newQ, numb: questions.length + 1 });
            setNewQ({ question: '', answer: '', category: '', options: ['', '', ''] });
            await fetchQuestions();
        } catch (error) {
            console.error("Savol qo‘shishda xatolik:", error);
            alert(getFirebaseErrorMessage(error));
        }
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
        } catch (error) {
            console.error("Massaviy yuklashda xatolik:", error);
            if (error instanceof SyntaxError) {
                alert("JSON xato!");
            } else {
                alert(getFirebaseErrorMessage(error));
            }
        }
    };

    const handleAddDigitalQuestions = async () => {
        if (!confirm("20 ta kompyuter savodxonligi savolini bazaga qo‘shilsinmi?")) return;

        try {
            const normalizeQuestion = (value) => String(value || '')
                .trim()
                .replace(/\s+/g, ' ')
                .toLowerCase();
            const existingQuestions = new Set(
                questions.map(q => normalizeQuestion(q.question))
            );
            const newQuestions = digitalQuestions.filter(
                q => !existingQuestions.has(normalizeQuestion(q.question))
            );

            if (newQuestions.length === 0) {
                alert("Bu 20 ta savol bazada allaqachon mavjud.");
                return;
            }

            const highestNumber = questions.reduce((max, q) => {
                const value = Number(q.numb);
                return Number.isFinite(value) ? Math.max(max, value) : max;
            }, 0);
            const batch = writeBatch(db);

            newQuestions.forEach((q, index) => {
                const d = doc(collection(db, 'questions'));
                batch.set(d, { ...q, numb: highestNumber + index + 1 });
            });

            await batch.commit();
            alert(`${newQuestions.length} ta yangi savol qo‘shildi!`);
            await fetchQuestions();
        } catch (error) {
            console.error("Savollarni qo‘shishda xatolik:", error);
            alert(`Savollarni qo‘shib bo‘lmadi!\n${getFirebaseErrorMessage(error)}`);
        }
    };

    const handleRemoveDuplicates = async () => {
        if (!confirm("Takror savollar o‘chirilib, qolgan savollar qayta raqamlanadi. Davom ettirilsinmi?")) return;

        try {
            const normalizeQuestion = (value) => String(value || '')
                .trim()
                .replace(/\s+/g, ' ')
                .toLowerCase();

            const seen = new Set();
            const uniqueQuestions = [];
            let duplicateCount = 0;

            for (const question of questions) {
                const key = normalizeQuestion(question.question);
                if (!key) continue;

                if (seen.has(key)) {
                    duplicateCount++;
                    continue;
                }

                seen.add(key);
                uniqueQuestions.push(question);
            }

            if (duplicateCount === 0) {
                alert("Takror savollar topilmadi.");
                return;
            }

            const seenIds = new Set(uniqueQuestions.map(q => q.id));
            const duplicateIds = questions
                .map(q => q.id)
                .filter(id => !seenIds.has(id));

            const operations = [
                ...duplicateIds.map(id => ({ type: 'delete', id })),
                ...uniqueQuestions.map((q, index) => ({
                    type: 'update',
                    id: q.id,
                    data: { ...q, numb: index + 1 }
                }))
            ];

            for (let start = 0; start < operations.length; start += 400) {
                const batch = writeBatch(db);
                const chunk = operations.slice(start, start + 400);

                for (const operation of chunk) {
                    const ref = doc(db, 'questions', operation.id);
                    if (operation.type === 'delete') {
                        batch.delete(ref);
                    } else {
                        const data = { ...operation.data };
                        delete data.id;
                        batch.set(ref, data);
                    }
                }

                await batch.commit();
            }

            alert(`${duplicateCount} ta takror savol o‘chirildi va ${uniqueQuestions.length} ta noyob savol raqamlandi.`);
            await fetchQuestions();
        } catch (error) {
            console.error("Takror savollarni tozalashda xatolik:", error);
            alert(getFirebaseErrorMessage(error));
        }
    };

    const handleReplaceWithDigitalQuestions = async () => {
        if (!confirm("Bazadagi barcha eski savollar o‘chirilib, faqat 20 ta hozirgi test savoli qoladi. Davom ettirilsinmi?")) return;

        try {
            const operations = [
                ...questions.map(q => ({ type: 'delete', id: q.id })),
                ...digitalQuestions.map((q, index) => ({
                    type: 'add',
                    id: null,
                    data: { ...q, numb: index + 1 }
                }))
            ];

            for (let start = 0; start < operations.length; start += 400) {
                const batch = writeBatch(db);
                const chunk = operations.slice(start, start + 400);

                for (const operation of chunk) {
                    if (operation.type === 'delete') {
                        batch.delete(doc(db, 'questions', operation.id));
                    } else {
                        batch.set(doc(collection(db, 'questions')), operation.data);
                    }
                }

                await batch.commit();
            }

            alert("Eski savollar o‘chirildi. Bazada faqat 20 ta yangi test qoldi.");
            await fetchQuestions();
        } catch (error) {
            console.error("Savollarni almashtirishda xatolik:", error);
            alert(getFirebaseErrorMessage(error));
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
                        <div className="flex flex-wrap gap-3">
                            <button
                                type="button"
                                onClick={handleRemoveDuplicates}
                                className="bg-orange-500 text-white px-5 py-3 rounded font-bold"
                            >
                                TAKROR SAVOLLARNI TOZALASH
                            </button>
                            <button
                                type="button"
                                onClick={handleReplaceWithDigitalQuestions}
                                className="bg-red-600 text-white px-5 py-3 rounded font-bold"
                            >
                                FAQAT 20 TA YANGI TESTNI QOLDIRISH
                            </button>
                        </div>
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
                                        <td className="p-4 font-bold text-blue-600">
                                            {r.score_50 ? `${r.score_50} / 50 ball (${r.score_percentage || r.weighted_percentage}%)` : `${r.weighted_percentage}%`}
                                        </td>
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
                        <div className="flex gap-3">
                            <button onClick={handleBulkUpload} className="bg-blue-600 text-white px-6 py-3 rounded font-bold">BAZAGA YUBORISH</button>
                            <button onClick={handleAddDigitalQuestions} className="bg-emerald-600 text-white px-6 py-3 rounded font-bold">20 TA KOMPYUTER SAVODXONLIGI TESTINI QO‘SHISH</button>
                        </div>
                    </div>
                )}
            </main>
        </div>
    );
}