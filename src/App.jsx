import { useState, useEffect, useCallback } from 'react';
import { db, sendResultToFirebase } from './firebase';
import { collection, getDocs } from 'firebase/firestore';
import Admin from './Admin';

function shuffleAndPick(array) {
  const shuffled = [...array];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled.slice(0, 100).map(q => ({
    ...q,
    options: q.options ? [...q.options].sort(() => Math.random() - 0.5) : []
  }));
}

export default function App() {
  const isAdminMode = window.location.pathname === '/admin';
  const [dbQuestions, setDbQuestions] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  // Talaba ma'lumotlari
  const [student, setStudent] = useState(() => {
    try {
      const saved = localStorage.getItem('hemis_student');
      return saved ? JSON.parse(saved) : { name: '', group: '' };
    } catch {
      return { name: '', group: '' };
    }
  });

  const [isLoggedIn, setIsLoggedIn] = useState(() => {
    return localStorage.getItem('hemis_isLoggedIn') === 'true';
  });

  const [questions, setQuestions] = useState(() => {
    try {
      const saved = localStorage.getItem('hemis_questions');
      const parsed = saved ? JSON.parse(saved) : [];
      return Array.isArray(parsed) ? parsed.filter(Boolean) : [];
    } catch {
      return [];
    }
  });

  const [currentIdx, setCurrentIdx] = useState(() => {
    const saved = localStorage.getItem('hemis_currentIdx');
    return saved ? parseInt(saved, 10) : 0;
  });

  const [selectedAnswers, setSelectedAnswers] = useState(() => {
    try {
      const saved = localStorage.getItem('hemis_selectedAnswers');
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  const [timeLeft, setTimeLeft] = useState(() => {
    const saved = localStorage.getItem('hemis_timeLeft');
    return saved ? parseInt(saved, 10) : 3600;
  });

  const [isFinished, setIsFinished] = useState(() => {
    return localStorage.getItem('hemis_isFinished') === 'true';
  });

  const [showWrongAnswers, setShowWrongAnswers] = useState(false);

  const [isSent, setIsSent] = useState(() => {
    return localStorage.getItem('hemis_isSent') === 'true';
  });

  // Firestore'dan savollarni yuklab olish
  useEffect(() => {
    const loadQuestions = async () => {
      try {
        const snap = await getDocs(collection(db, 'questions'));
        const list = snap.docs.map(doc => doc.data());
        setDbQuestions(list);
      } catch (error) {
        console.error("Savollarni yuklashda xatolik:", error);
      } finally {
        setIsLoading(false);
      }
    };
    loadQuestions();
  }, []);

  // LocalStorage sync
  useEffect(() => {
    localStorage.setItem('hemis_student', JSON.stringify(student));
  }, [student]);

  useEffect(() => {
    localStorage.setItem('hemis_isLoggedIn', isLoggedIn);
  }, [isLoggedIn]);

  useEffect(() => {
    localStorage.setItem('hemis_questions', JSON.stringify(questions));
  }, [questions]);

  useEffect(() => {
    localStorage.setItem('hemis_currentIdx', currentIdx);
  }, [currentIdx]);

  useEffect(() => {
    localStorage.setItem('hemis_selectedAnswers', JSON.stringify(selectedAnswers));
  }, [selectedAnswers]);

  useEffect(() => {
    localStorage.setItem('hemis_timeLeft', timeLeft);
  }, [timeLeft]);

  useEffect(() => {
    localStorage.setItem('hemis_isFinished', isFinished);
  }, [isFinished]);

  useEffect(() => {
    localStorage.setItem('hemis_isSent', isSent);
  }, [isSent]);

  // Taymer
  useEffect(() => {
    if (!isLoggedIn || isFinished) return;

    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          // When time runs out, mark finished and set to 0
          setIsFinished(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [isLoggedIn, isFinished]);

  // Sahifadan chiqib ketish ogohlantirishi
  useEffect(() => {
    const handleBeforeUnload = (e) => {
      if (isLoggedIn && !isFinished) {
        e.preventDefault();
        e.returnValue = 'Imtihon yakunlanmagan!';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isLoggedIn, isFinished]);

  // Natijani hisoblash
  const calculateResult = useCallback(() => {
    let correctCount = 0;
    const validQuestions = questions.filter(q => q && q.numb !== undefined);
    const stats = {};

    validQuestions.forEach((q) => {
      const isCorrect = selectedAnswers[q.numb] === q.answer;
      if (isCorrect) correctCount++;

      const cat = q.category || "Noma'lum Fan";
      if (!stats[cat]) stats[cat] = { correct: 0, total: 0 };
      stats[cat].total++;
      if (isCorrect) stats[cat].correct++;
    });

    const rawPercentage = validQuestions.length > 0 ? (correctCount / validQuestions.length) * 100 : 0;
    const rawScore50 = validQuestions.length > 0
      ? (correctCount / validQuestions.length) * 50
      : 0;

    const categories = Object.keys(stats);
    let totalCategoryPercentages = 0;
    categories.forEach(catName => {
      const catStat = stats[catName];
      const catPercentage = catStat.total > 0 ? (catStat.correct / catStat.total) * 100 : 0;
      totalCategoryPercentages += catPercentage;
    });

    const weightedPercentage = categories.length > 0 ? totalCategoryPercentages / categories.length : 0;

    const getGrade = (pct) => {
      if (pct < 60) return 2;
      if (pct < 70) return 3;
      if (pct < 86) return 4;
      return 5;
    };

    const getReadiness = (pct, threshold) => {
      let r = (pct / threshold) * 100;
      return r > 100 ? 100 : r;
    };

    return {
      total: validQuestions.length,
      correct: correctCount,
      wrong: validQuestions.length - correctCount,
      percentage: rawPercentage.toFixed(1),
      weightedPercentage: weightedPercentage.toFixed(1),
      score50: rawScore50.toFixed(1),
      passed: rawPercentage >= 86,

      rawGrade: getGrade(rawPercentage),
      weightedGrade: getGrade(weightedPercentage),

      raw3Readiness: getReadiness(rawScore50, 30).toFixed(1),
      raw4Readiness: getReadiness(rawScore50, 35).toFixed(1),
      raw5Readiness: getReadiness(rawScore50, 43).toFixed(1),

      weighted3Readiness: getReadiness(rawScore50, 30).toFixed(1),
      weighted4Readiness: getReadiness(rawScore50, 35).toFixed(1),
      weighted5Readiness: getReadiness(rawScore50, 43).toFixed(1),
    };
  }, [questions, selectedAnswers]);

  // Natijani Firebase'ga yuborish
  useEffect(() => {
    if (!(isFinished && !isSent && questions.length > 0)) return;
    let mounted = true;

    (async () => {
      try {
        const result = calculateResult();
        const dataToSave = {
          student_name: student.name,
          student_group: student.group,
          total_questions: result.total,
          correct_answers: result.correct,
          wrong_answers: result.wrong,
          score_percentage: result.percentage,
          score_50: result.score50,
          passed: result.passed,
          weighted_percentage: result.weightedPercentage,
          raw_grade: result.rawGrade,
          weighted_grade: result.weightedGrade,
          weighted_3_readiness: result.weighted3Readiness,
          weighted_4_readiness: result.weighted4Readiness,
          weighted_5_readiness: result.weighted5Readiness
        };

        await sendResultToFirebase(dataToSave);
        if (mounted) setIsSent(true);
      } catch (err) {
        console.error('Failed to send result to Firebase:', err);
      }
    })();

    return () => { mounted = false; };
  }, [isFinished, isSent, questions, student.name, student.group, calculateResult]);

  const formatTime = (seconds) => {
    const h = Math.floor(seconds / 3600).toString().padStart(2, '0');
    const m = Math.floor((seconds % 3600) / 60).toString().padStart(2, '0');
    const s = (seconds % 60).toString().padStart(2, '0');
    return `${h}:${m}:${s}`;
  };

  const handleSelectOption = (optionText) => {
    if (!questions || !questions[currentIdx]) return;
    setSelectedAnswers({
      ...selectedAnswers,
      [questions[currentIdx].numb]: optionText,
    });
  };

  const handleStartExam = (e) => {
    e.preventDefault();
    if (!student.name.trim() || !student.group.trim()) {
      alert("Iltimos, barcha maydonlarni to'ldiring!");
      return;
    }

    if (dbQuestions.length === 0) {
      alert("Bazada hali savollar mavjud emas! Iltimos, Admin panel orqali savol yuklang.");
      return;
    }

    const generatedQuestions = shuffleAndPick(dbQuestions);
    setQuestions(generatedQuestions);
    setCurrentIdx(0);
    setSelectedAnswers({});
    setTimeLeft(3600);
    setIsFinished(false);
    setIsLoggedIn(true);
    setShowWrongAnswers(false);
    setIsSent(false);
    localStorage.removeItem('hemis_isSent');
  };

  const handleClearAndReset = () => {
    localStorage.removeItem('hemis_student');
    localStorage.removeItem('hemis_isLoggedIn');
    localStorage.removeItem('hemis_questions');
    localStorage.removeItem('hemis_currentIdx');
    localStorage.removeItem('hemis_selectedAnswers');
    localStorage.removeItem('hemis_timeLeft');
    localStorage.removeItem('hemis_isFinished');
    localStorage.removeItem('hemis_isSent');

    setStudent({ name: '', group: '' });
    setIsLoggedIn(false);
    setQuestions([]);
    setCurrentIdx(0);
    setSelectedAnswers({});
    setTimeLeft(3600);
    setIsFinished(false);
    setShowWrongAnswers(false);
    setIsSent(false);
  };

  // 1. Admin Mode
  if (isAdminMode) return <Admin />;

  // 2. Yuklanish holati
  if (isLoading) {
    return (
      <div className="min-h-screen bg-[#f3f4f6] flex items-center justify-center p-4">
        <div className="text-gray-600 font-medium">Savollar bazasi yuklanmoqda...</div>
      </div>
    );
  }

  // 3. Login ekrani
  if (!isLoggedIn) {
    return (
      <div className="min-h-screen bg-[#f3f4f6] flex items-center justify-center p-4 text-[#495057]">
        <div className="bg-white rounded border border-gray-300 shadow-md max-w-sm w-full">
          <div className="bg-[#2a3042] text-white p-5 font-bold text-center rounded-t tracking-wide text-lg">
            HEMIS OTM <span className="text-xs font-normal text-gray-400">v4.0</span>
          </div>
          <form onSubmit={handleStartExam} className="p-6 space-y-4">
            <h3 className="text-center font-semibold text-sm text-gray-600 uppercase tracking-wider mb-2">
              Imtihonga kirish
            </h3>
            <div>
              <label className="block text-xs font-semibold text-gray-500 mb-1">F.I.SH (Talaba)</label>
              <input
                type="text"
                required
                placeholder="Masalan: Safarov Sarvar"
                value={student.name}
                onChange={(e) => setStudent({ ...student, name: e.target.value })}
                className="w-full px-3 py-2 border rounded text-sm focus:outline-hidden focus:ring-1 focus:ring-[#556ee6]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-500 mb-1">Guruh</label>
              <input
                type="text"
                required
                placeholder="Masalan: KI-601-22"
                value={student.group}
                onChange={(e) => setStudent({ ...student, group: e.target.value })}
                className="w-full px-3 py-2 border rounded text-sm focus:outline-hidden focus:ring-1 focus:ring-[#556ee6]"
              />
            </div>
            <button
              type="submit"
              className="w-full bg-[#556ee6] hover:bg-[#4458b8] text-white font-medium py-2 rounded transition text-sm shadow-sm pt-2 cursor-pointer"
            >
              Imtihonni boshlash
            </button>
          </form>
        </div>
      </div>
    );
  }

  // 4. Imtihon yakunlanganda (Natijalar ekrani)
  if (isFinished) {
    const result = calculateResult();
    const grade = result.rawGrade;

    const { notificationText, alertBg } = !result.passed
      ? { notificationText: `Imtihondan o'tmadingiz — 43 / 50 yoki 86% talab qilinadi`, alertBg: "bg-red-50 border-red-200 text-red-700" }
      : grade === 3
      ? { notificationText: "Imtihondan o'tdingiz — 3 (Qoniqarli)", alertBg: "bg-amber-50 border-amber-200 text-amber-700" }
      : grade === 4
      ? { notificationText: "Imtihondan o'tdingiz — 4 (Yaxshi)", alertBg: "bg-blue-50 border-blue-200 text-blue-700" }
      : { notificationText: "Imtihondan o'tdingiz — 5 (A'lo)", alertBg: "bg-green-50 border-green-200 text-green-700" };

    const getGradeLabel = (g) => {
      if (g === 5) return "5 (A'lo)";
      if (g === 4) return "4 (Yaxshi)";
      if (g === 3) return "3 (Qoniarli)";
      return "2 (Qoniqarsiz)";
    };

    return (
      <div className="min-h-screen bg-[#f3f4f6] flex items-center justify-center p-4 text-[#495057]">
        <div className={`bg-white rounded border border-gray-300 shadow-sm w-full transition-all duration-300 ${showWrongAnswers ? 'max-w-3xl' : 'max-w-md'}`}>
          <div className="bg-[#2a3042] text-white p-4 font-semibold text-center rounded-t">
            Imtihon natijasi
          </div>
          <div className="p-6 space-y-4">
            <div className={`p-4 border rounded-sm text-sm font-medium text-center ${alertBg}`}>
              {notificationText}
            </div>

            <div className="border rounded bg-gray-50 p-4 space-y-2 text-sm text-gray-700">
              <div className="flex justify-between border-b pb-1">
                <span>Talaba:</span>
                <span className="font-semibold text-gray-900">{student.name}</span>
              </div>
              <div className="flex justify-between border-b pb-1">
                <span>Guruh:</span>
                <span className="font-semibold text-gray-900">{student.group}</span>
              </div>
              <div className="flex justify-between border-b pb-1">
                <span>Umumiy savollar:</span>
                <span className="font-semibold text-gray-900">{result.total} ta</span>
              </div>
              <div className="flex justify-between border-b pb-1">
                <span>To'g'ri javoblar:</span>
                <span className="font-semibold text-green-600">{result.correct} ta</span>
              </div>
              <div className="flex justify-between border-b pb-1">
                <span>Xato javoblar:</span>
                <span className="font-semibold text-red-500">{result.wrong} ta</span>
              </div>
              <div className="flex justify-between border-b pb-1">
                <span>Umumiy to'plangan ball:</span>
                <span className="font-semibold text-gray-700">{result.score50} / 50 ball ({result.percentage}%)</span>
              </div>
              <div className="flex justify-between border-b pb-1">
                <span>O‘tish marzasi:</span>
                <span className="font-semibold text-purple-600">43 / 50 ball (86%)</span>
              </div>

              <div className="flex justify-between border-b pb-1 pt-1 font-bold text-gray-900">
                <span>Yakuniy Imtihon Bahosi:</span>
                <span className={grade === 5 ? "text-green-600" : grade === 4 ? "text-blue-600" : grade === 3 ? "text-amber-600" : "text-red-600"}>
                  {getGradeLabel(grade)}
                </span>
              </div>

              <div className="pt-2 space-y-1 text-xs text-gray-500">
                <div className="font-semibold text-gray-700 mb-1">Baholar bo'yicha tayyorgarlik darajasi:</div>
                <div className="flex justify-between">
                  <span>3-lik marrasi (30 / 50 ball):</span>
                  <span className="font-bold text-amber-600">{result.weighted3Readiness} %</span>
                </div>
                <div className="flex justify-between">
                  <span>4-lik marrasi (35 / 50 ball):</span>
                  <span className="font-bold text-blue-600">{result.weighted4Readiness} %</span>
                </div>
                <div className="flex justify-between">
                  <span>5-lik / o‘tish marrasi (43 / 50 ball):</span>
                  <span className="font-bold text-green-600">{result.weighted5Readiness} %</span>
                </div>
              </div>
            </div>

            {result.wrong > 0 && (
              <button
                onClick={() => setShowWrongAnswers(!showWrongAnswers)}
                className="w-full bg-[#556ee6] hover:bg-[#4458b8] text-white font-medium py-2 rounded transition text-sm shadow-sm font-semibold cursor-pointer"
              >
                {showWrongAnswers ? "Xatolarni yashirish" : "Xato javob berilgan testlarni ko'rish"}
              </button>
            )}

            {showWrongAnswers && result.wrong > 0 && (
              <div className="mt-4 pt-4 border-t border-gray-200 max-h-[380px] overflow-y-auto space-y-4 pr-1 scrollbar-thin text-left">
                <h4 className="font-bold text-xs text-[#2a3042] uppercase tracking-wider mb-2">
                  Xato qilingan savollar ro'yxati:
                </h4>
                {questions.map((q, idx) => {
                  if (!q || q.numb === undefined) return null;
                  const userAnswer = selectedAnswers[q.numb];
                  if (userAnswer === q.answer) return null;

                  return (
                    <div key={q.numb || idx} className="p-4 border border-red-100 bg-red-50/10 rounded space-y-2.5">
                      <div className="text-sm font-semibold text-gray-800 leading-relaxed">
                        Savol: {q.question}
                      </div>
                      <div className="space-y-1.5">
                        {q.options?.map((option, oIdx) => {
                          let optionClass = "border-gray-200 bg-white text-gray-700";
                          let statusText = "";

                          if (option === q.answer) {
                            optionClass = "bg-green-100 text-green-800 border-green-300 font-medium";
                            statusText = "✓ To'g'ri javob";
                          } else if (option === userAnswer) {
                            optionClass = "bg-red-100 text-red-800 border-red-300 font-medium";
                            statusText = "✗ Sizning variantingiz";
                          }

                          return (
                            <div key={oIdx} className={`p-2.5 border rounded text-xs flex justify-between items-center ${optionClass}`}>
                              <span className="leading-tight">{option}</span>
                              {statusText && (
                                <span className="text-[10px] uppercase tracking-wider font-bold ml-2 shrink-0 opacity-90">
                                  {statusText}
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <button
              onClick={handleClearAndReset}
              className="w-full bg-[#34c38f] hover:bg-[#2ca67a] text-white font-medium py-2 rounded transition text-sm shadow-sm cursor-pointer"
            >
              Chiqish / Yangi talaba
            </button>
          </div>
        </div>
      </div>
    );
  }

  const currentQuestion = questions[currentIdx];

  // 5. Kesh yoki sessiya buzilgandagi holat
  if (isLoggedIn && (!questions || questions.length === 0 || !currentQuestion)) {
    return (
      <div className="min-h-screen bg-[#f3f4f6] flex items-center justify-center p-4">
        <div className="bg-white p-6 rounded border border-gray-300 shadow-md text-center max-w-sm w-full">
          <p className="text-sm font-medium text-red-600 mb-4">
            Sessiya yoki kesh xotirasida uzilish aniqlandi.
          </p>
          <button
            onClick={handleClearAndReset}
            className="w-full bg-[#556ee6] hover:bg-[#4458b8] text-white font-medium py-2 rounded transition text-sm shadow-sm uppercase tracking-wider text-xs cursor-pointer"
          >
            Tizimni tozalab, qayta kirish
          </button>
        </div>
      </div>
    );
  }

  // 6. Asosiy imtihon interfeysi
  return (
    <div className="min-h-screen bg-[#f8f9fa] flex flex-col text-[#495057] select-none">
      <header className="bg-[#2a3042] text-white h-16 px-6 flex justify-between items-center shadow-sm">
        <div className="flex items-center space-x-3">
          <div className="font-bold text-lg tracking-wider border-r border-gray-600 pr-3">
            HEMIS <span className="text-xs font-normal text-gray-400">v4.0</span>
          </div>
          <div className="text-sm font-medium text-gray-300 hidden md:block">
            Qarshi davlat texnika universiteti
          </div>
        </div>

        <div className="flex items-center space-x-4">
          <div className="bg-[#32394e] px-4 py-1.5 rounded text-sm font-mono font-bold text-[#34c38f] border border-[#3d455d]">
            {formatTime(timeLeft)}
          </div>
          <button
            onClick={() => { if (confirm("Imtihonni yakunlamoqchimisiz?")) setIsFinished(true); }}
            className="bg-[#f46a6a] hover:bg-[#e15b5b] text-white text-xs font-semibold px-4 py-2 rounded transition uppercase tracking-wider cursor-pointer"
          >
            Yakunlash
          </button>
        </div>
      </header>

      <div className="bg-white border-b border-gray-200 px-6 py-3 shadow-sm grid grid-cols-1 md:grid-cols-3 gap-2 text-xs text-gray-600">
        <div>
          <span className="font-semibold text-gray-400">Talaba:</span>{' '}
          <span className="text-gray-800 font-medium">{student.name}</span>
        </div>
        <div>
          <span className="font-semibold text-gray-400">Fan:</span>{' '}
          <span className="text-gray-800 font-medium">
            {currentQuestion?.category || "Kompyuter muhandisligi asoslari"}
          </span>
        </div>
        <div className="md:text-right">
          <span className="font-semibold text-gray-400">Guruh:</span>{' '}
          <span className="text-gray-800 font-medium">{student.group}</span>
        </div>
      </div>

      <div className="flex-1 grid grid-cols-1 lg:grid-cols-4 gap-6 p-6 max-w-[1500px] w-full mx-auto">
        <main className="lg:col-span-3 bg-white rounded border border-gray-200 shadow-sm p-6 flex flex-col justify-between min-h-[450px]">
          <div>
            <div className="text-xs font-bold text-blue-600 border-b border-gray-100 pb-3 mb-5 uppercase tracking-wider">
              Savol № {currentIdx + 1}
            </div>

            <div className="text-[15px] font-medium text-[#2d3748] mb-6 leading-relaxed whitespace-pre-line">
              {currentQuestion?.question}
            </div>

            <div className="space-y-2.5">
              {currentQuestion?.options?.map((option, idx) => {
                const isSelected = currentQuestion?.numb !== undefined ? selectedAnswers[currentQuestion.numb] === option : false;
                return (
                  <div
                    key={idx}
                    onClick={() => handleSelectOption(option)}
                    className={`flex items-start p-3.5 border rounded cursor-pointer transition-all ${isSelected
                      ? 'border-[#556ee6] bg-[#556ee6]/5 text-[#2a3042] font-medium'
                      : 'border-gray-200 hover:bg-gray-50 text-[#495057]'
                      }`}
                  >
                    <div className="flex items-center h-5">
                      <input
                        type="radio"
                        name={`question-${currentQuestion?.numb}`}
                        checked={isSelected}
                        onChange={() => handleSelectOption(option)}
                        className="h-4 w-4 text-[#556ee6]"
                      />
                    </div>
                    <span className="ml-3 text-sm leading-tight">{option}</span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex justify-between items-center mt-8 pt-4 border-t border-gray-100">
            <button
              onClick={() => setCurrentIdx((prev) => Math.max(prev - 1, 0))}
              disabled={currentIdx === 0}
              className="px-4 py-2 border border-gray-300 rounded text-xs font-medium text-gray-600 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
            >
              ← Oldingi savol
            </button>

            {currentIdx < questions.length - 1 ? (
              <button
                onClick={() => setCurrentIdx((prev) => prev + 1)}
                className="px-5 py-2 bg-[#556ee6] hover:bg-[#4458b8] text-white text-xs font-medium rounded transition shadow-sm cursor-pointer"
              >
                Keyingi savol →
              </button>
            ) : (
              <button
                onClick={() => { if (confirm("Imtihonni yakunlamoqchimisiz?")) setIsFinished(true); }}
                className="px-5 py-2 bg-[#34c38f] hover:bg-[#2ca67a] text-white text-xs font-medium rounded transition shadow-sm cursor-pointer"
              >
                Imtihonni yakunlash
              </button>
            )}
          </div>
        </main>

        <aside className="bg-white rounded border border-gray-200 shadow-sm p-4 h-[550px] flex flex-col justify-between">
          <div>
            <div className="text-xs font-bold text-gray-500 mb-4 uppercase tracking-wider border-b border-gray-100 pb-2">
              Savollar xaritasi ({questions.length} ta)
            </div>

            <div className="grid grid-cols-5 gap-2 overflow-y-auto max-h-[400px] pr-1 scrollbar-thin">
              {questions.map((q, idx) => {
                if (!q || q.numb === undefined) return null;
                const isAnswered = selectedAnswers[q.numb] !== undefined;
                const isActive = idx === currentIdx;

                let cellStyle = "border-gray-200 text-gray-600 bg-white hover:bg-gray-50";
                if (isAnswered) cellStyle = "bg-[#d1e7dd] border-[#badbcc] text-[#0f5132]";
                if (isActive) cellStyle = "bg-[#556ee6] border-[#556ee6] text-white shadow-sm ring-2 ring-[#556ee6]/30";

                return (
                  <button
                    key={q.numb || idx}
                    onClick={() => setCurrentIdx(idx)}
                    className={`h-9 w-full rounded border text-xs font-bold transition flex items-center justify-center cursor-pointer ${cellStyle}`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-gray-100 space-y-2 text-[11px] text-gray-500">
            <div className="flex items-center">
              <span className="w-3 h-3 bg-[#556ee6] rounded-xs mr-2"></span>
              <span>Joriy savol</span>
            </div>
            <div className="flex items-center">
              <span className="w-3 h-3 bg-[#d1e7dd] border border-[#badbcc] rounded-xs mr-2"></span>
              <span>Javob berilgan</span>
            </div>
            <div className="flex items-center">
              <span className="w-3 h-3 bg-white border border-gray-200 rounded-xs mr-2"></span>
              <span>Javob berilmagan</span>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}