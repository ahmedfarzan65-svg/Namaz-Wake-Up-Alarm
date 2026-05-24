import React, { useState, useEffect, useRef } from 'react';
import { 
  Clock, 
  MapPin, 
  Volume2, 
  VolumeX, 
  Bell, 
  BellOff, 
  CheckCircle2, 
  AlertTriangle,
  RotateCcw,
  Sparkles,
  AlarmClock
} from 'lucide-react';

// List of major Pakistani cities
const PAKISTANI_CITIES = [
  "Lahore", "Karachi", "Islamabad", "Rawalpindi", "Peshawar", "Quetta", "Multan", "Faisalabad", "Sialkot"
];

// Helper to convert 24hr API string (e.g. "05:15") to 12hr format for UI display
const convertTo12Hour = (timeStr) => {
  if (!timeStr) return "...";
  const [hours, minutes] = timeStr.split(':');
  let hr = parseInt(hours, 10);
  const ampm = hr >= 12 ? 'PM' : 'AM';
  hr = hr % 12;
  hr = hr ? hr : 12; // the hour '0' should be '12'
  return `${String(hr).padStart(2, '0')}:${minutes} ${ampm}`;
};

export default function App() {
  // --- State Variables ---
  const [city, setCity] = useState("Lahore");
  const [currentTime, setCurrentTime] = useState(new Date());
  const [prayerTimings, setPrayerTimings] = useState({
    Fajr: "", Dhuhr: "", Asr: "", Maghrib: "", Isha: ""
  });
  const [activeAlarms, setActiveAlarms] = useState({
    Fajr: true, Dhuhr: true, Asr: true, Maghrib: true, Isha: true
  });
  
  const [loading, setLoading] = useState(false);
  const [apiError, setApiError] = useState("");
  const [audioEnabled, setAudioEnabled] = useState(false);
  
  // Alarm Trigger States
  const [isAlarmRinging, setIsAlarmRinging] = useState(false);
  const [activeAlarmPrayer, setActiveAlarmPrayer] = useState("");
  const [mathProblem, setMathProblem] = useState({ question: "", answer: 0 });
  const [userAnswer, setUserAnswer] = useState("");
  const [mathError, setMathError] = useState(false);
  const [showToast, setShowToast] = useState(false);

  // --- NEW: Custom Personal Alarm States ---
  const [customAlarmTime, setCustomAlarmTime] = useState(""); // Holds "HH:MM" 24hr format from input
  const [isCustomAlarmSet, setIsCustomAlarmSet] = useState(false);

  // --- Refs ---
  const audioCtxRef = useRef(null);
  const soundIntervalRef = useRef(null);
  const lastTriggeredMinute = useRef("");

  // --- 1. Audio Setup & Permissions ---
  useEffect(() => {
    // Initialize Web Audio Context inside the client browser safely
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (AudioContextClass) {
      audioCtxRef.current = new AudioContextClass();
    }

    return () => {
      stopHardwareAlarmTone();
    };
  }, []);

  const enableAudioContext = () => {
    if (audioCtxRef.current && audioCtxRef.current.state === 'suspended') {
      audioCtxRef.current.resume().then(() => {
        setAudioEnabled(true);
      });
    } else {
      setAudioEnabled(true);
    }
  };

  // Generates a piercing, high-volume hardware alert tone sequence bypassing external CDNs
  const startHardwareAlarmTone = () => {
    if (!audioCtxRef.current) return;
    
    if (audioCtxRef.current.state === 'suspended') {
      audioCtxRef.current.resume();
    }

    // Clear any loose intervals running from earlier tests
    if (soundIntervalRef.current) clearInterval(soundIntervalRef.current);

    const playBeep = () => {
      try {
        const ctx = audioCtxRef.current;
        const osc = ctx.createOscillator();
        const gainNode = ctx.createGain();

        osc.type = 'sawtooth'; // High-intensity wave format
        osc.frequency.setValueAtTime(950, ctx.currentTime); // Sharp frequency
        
        gainNode.gain.setValueAtTime(0.8, ctx.currentTime); // Loud volume setting
        
        osc.connect(gainNode);
        gainNode.connect(ctx.destination);
        
        osc.start();
        // Beep duration holds for 120 milliseconds
        osc.stop(ctx.currentTime + 0.12);
      } catch (e) {
        console.error("Audio generation failed:", e);
      }
    };

    // Creates a continuous looping alarm rhythm sequence
    playBeep();
    soundIntervalRef.current = setInterval(playBeep, 250);
    setAudioEnabled(true);
  };

  const stopHardwareAlarmTone = () => {
    if (soundIntervalRef.current) {
      clearInterval(soundIntervalRef.current);
      soundIntervalRef.current = null;
    }
  };

  const testAudio = () => {
    enableAudioContext();
    startHardwareAlarmTone();
    setTimeout(() => {
      stopHardwareAlarmTone();
    }, 3000); // Shuts down automatic tone diagnostic check after 3 seconds
  };

  // --- 2. Live Ticking Clock & Alarm Engine ---
  useEffect(() => {
    const timer = setInterval(() => {
      const now = new Date();
      setCurrentTime(now);

      const currentHHMM = now.toTimeString().split(' ')[0].substring(0, 5);

      if (!isAlarmRinging && lastTriggeredMinute.current !== currentHHMM) {
        // A. Check Custom Personal Alarm first
        if (isCustomAlarmSet && customAlarmTime === currentHHMM) {
          triggerAlarm("Custom Setting");
          setIsCustomAlarmSet(false); // Turn off switch once fired
          lastTriggeredMinute.current = currentHHMM;
          return;
        }

        // B. Look through active prayer schedules
        Object.entries(prayerTimings).forEach(([prayerName, prayerTime]) => {
          if (activeAlarms[prayerName] && prayerTime === currentHHMM) {
            triggerAlarm(prayerName);
            lastTriggeredMinute.current = currentHHMM;
          }
        });
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [prayerTimings, activeAlarms, isAlarmRinging, customAlarmTime, isCustomAlarmSet]);

  // --- 3. Fetching Prayer Timings via Aladhan API ---
  useEffect(() => {
    const fetchPrayerTimes = async () => {
      setLoading(true);
      setApiError("");
      try {
        const response = await fetch(`https://api.aladhan.com/v1/timingsByCity?city=${city}&country=Pakistan&method=1`);
        if (!response.ok) throw new Error("Failed to fetch accurate prayer times.");
        const data = await response.json();
        
        const timings = data.data.timings;
        setPrayerTimings({
          Fajr: timings.Fajr,
          Dhuhr: timings.Dhuhr,
          Asr: timings.Asr,
          Maghrib: timings.Maghrib,
          Isha: timings.Isha
        });
      } catch (err) {
        setApiError(err.message || "Something went wrong fetching data.");
      } finally {
        setLoading(false);
      }
    };

    fetchPrayerTimes();
  }, [city]);

  // --- 4. Alarm Logic & Math Generation ---
  const generateMathProblem = () => {
    const operators = ['+', '-'];
    const op = operators[Math.floor(Math.random() * operators.length)];
    let num1, num2, question, answer;

    // Focused exclusively on easy equations as requested (e.g. 2+2, 3+3, 7+5)
    if (op === '+') {
      num1 = Math.floor(Math.random() * 8) + 2; // 2 to 9
      num2 = Math.floor(Math.random() * 8) + 2; // 2 to 9
      question = `${num1} + ${num2}`;
      answer = num1 + num2;
    } else {
      num1 = Math.floor(Math.random() * 9) + 10; // 10 to 18
      num2 = Math.floor(Math.random() * 8) + 1;  // 1 to 8
      question = `${num1} - ${num2}`;
      answer = num1 - num2;
    }

    setMathProblem({ question, answer });
    setUserAnswer("");
    setMathError(false);
  };

  const triggerAlarm = (label) => {
    setIsAlarmRinging(true);
    setActiveAlarmPrayer(label);
    generateMathProblem();
    startHardwareAlarmTone();
  };

  const handleToggleCustomAlarmSetting = () => {
    enableAudioContext();
    if (!customAlarmTime) {
      alert("Please choose a valid time first.");
      return;
    }
    setIsCustomAlarmSet(!isCustomAlarmSet);
  };

  const handleVerifyMathAnswer = (e) => {
    e.preventDefault();
    if (parseInt(userAnswer, 10) === mathProblem.answer) {
      stopHardwareAlarmTone();
      setIsAlarmRinging(false);
      setShowToast(true);
      setTimeout(() => setShowToast(false), 5000);
    } else {
      setMathError(true);
      setUserAnswer("");
      setTimeout(() => setMathError(false), 500);
    }
  };

  const toggleAlarmSetting = (prayer) => {
    setActiveAlarms(prev => ({ ...prev, [prayer]: !prev[prayer] }));
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between font-sans selection:bg-emerald-500/30 selection:text-emerald-400">
      
      {/* --- TOP BAR HEADER --- */}
      <header className="border-b border-slate-900 bg-slate-900/40 backdrop-blur-md sticky top-0 z-40">
        <div className="max-w-5xl mx-auto px-4 py-4 flex flex-col sm:flex-row justify-between items-center gap-4">
          <div className="flex items-center gap-3">
            <div className="bg-emerald-500/10 p-2.5 rounded-xl border border-emerald-500/20 text-emerald-400">
              <Clock className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight bg-gradient-to-r from-emerald-400 to-teal-200 bg-clip-text text-transparent">
                Namaz Wake-Up Alarm
              </h1>
              <p className="text-xs text-slate-400">Clean, precise, anti-snooze wake up module.</p>
            </div>
          </div>

          {/* Browser Audio Onboarding Validation Banner */}
          {!audioEnabled ? (
            <button 
              onClick={enableAudioContext}
              className="w-full sm:w-auto flex items-center justify-center gap-2 text-xs font-semibold px-4 py-2 bg-amber-500/10 text-amber-400 border border-amber-500/30 rounded-lg hover:bg-amber-500/20 active:scale-[0.98] transition-all cursor-pointer animate-pulse"
            >
              <AlertTriangle className="w-4 h-4 text-amber-400" />
              <span>Grant System Audio Permission</span>
            </button>
          ) : (
            <div className="flex items-center gap-1.5 text-xs text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-3 py-1.5 rounded-lg">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping"></span>
              Audio System Armed
            </div>
          )}
        </div>
      </header>

      {/* --- DASHBOARD WRAPPER --- */}
      <main className="max-w-5xl w-full mx-auto p-4 flex-grow flex flex-col justify-center gap-8 my-6">
        
        {/* Dynamic Global Dashboard Status */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          
          {/* Live System Time Module */}
          <div className="bg-gradient-to-br from-slate-900 to-slate-900/50 p-6 rounded-2xl border border-slate-800/80 flex flex-col justify-between shadow-xl">
            <span className="text-xs font-bold tracking-widest text-slate-500 uppercase flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span> Current Local Time
            </span>
            <div className="my-4">
              <div className="text-4xl font-black tracking-mono text-slate-100 font-mono">
                {currentTime.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true })}
              </div>
              <p className="text-xs text-slate-400 mt-1">
                {currentTime.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}
              </p>
            </div>
          </div>

          {/* Location Selection Engine */}
          <div className="bg-slate-900 p-6 rounded-2xl border border-slate-800 flex flex-col justify-between shadow-xl">
            <div>
              <span className="text-xs font-bold tracking-widest text-slate-500 uppercase flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-slate-500" /> Targeted Jurisdiction
              </span>
              <p className="text-xs text-slate-400 mt-1">Calculations update dynamically per city updates.</p>
            </div>
            
            <div className="mt-4 relative">
              <select 
                value={city} 
                onChange={(e) => setCity(e.target.value)}
                className="w-full bg-slate-950 text-slate-200 border border-slate-800 focus:border-emerald-500 rounded-xl px-4 py-3 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500/20 transition-all cursor-pointer appearance-none"
              >
                {PAKISTANI_CITIES.map((c) => (
                  <option key={c} value={c}>{c}, Pakistan</option>
                ))}
              </select>
              <div className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-slate-500 text-xs">
                ▼
              </div>
            </div>
          </div>

          {/* --- BRAND NEW: SET PERSONAL CUSTOM ALARM CLOCK PANEL --- */}
          <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl flex flex-col justify-between shadow-xl">
            <div>
              <span className="text-xs font-bold tracking-widest text-emerald-400 uppercase flex items-center gap-1.5">
                <AlarmClock className="w-4 h-4 text-emerald-400" /> Custom Personal Alarm
              </span>
              <p className="text-xs text-slate-400 mt-1">Set an alarm that requires math validation to turn off.</p>
            </div>

            <div className="mt-4 flex flex-col gap-2">
              <input 
                type="time"
                disabled={isCustomAlarmSet}
                value={customAlarmTime}
                onChange={(e) => setCustomAlarmTime(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 text-slate-100 text-sm rounded-xl px-3 py-2 text-center font-mono focus:outline-none focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/20 disabled:opacity-50"
              />

              <button
                onClick={handleToggleCustomAlarmSetting}
                className={`w-full text-xs font-bold py-2.5 px-4 rounded-xl transition-all active:scale-[0.98] flex items-center justify-center gap-2 cursor-pointer shadow-md ${
                  isCustomAlarmSet 
                    ? 'bg-rose-500/20 text-rose-400 border border-rose-500/40 hover:bg-rose-500/30' 
                    : 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                }`}
              >
                {isCustomAlarmSet ? (
                  <>
                    <span className="w-1.5 h-1.5 rounded-full bg-rose-400 animate-ping"></span>
                    Cancel Alarm ({convertTo12Hour(customAlarmTime)})
                  </>
                ) : (
                  "Set Alarm"
                )}
              </button>
            </div>
          </div>

        </div>

        {/* --- TIMINGS LAYOUT MATRIX --- */}
        <div>
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-400">Daily Prayer Schedules</h2>
            {loading && <span className="text-xs text-emerald-400 animate-pulse">Synchronizing API feeds...</span>}
            {apiError && <span className="text-xs text-rose-400">{apiError}</span>}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-5 gap-4">
            {Object.keys(prayerTimings).map((prayer) => {
              const active = activeAlarms[prayer];
              const apiRawTime = prayerTimings[prayer];
              const displayTime = convertTo12Hour(apiRawTime);

              return (
                <div 
                  key={prayer}
                  className={`relative p-5 rounded-xl border transition-all duration-300 flex flex-col justify-between gap-4 shadow-md ${
                    active 
                      ? 'bg-slate-900/90 border-slate-800 hover:border-slate-700' 
                      : 'bg-slate-900/30 border-slate-900/60 opacity-60'
                  }`}
                >
                  <div className="flex justify-between items-start">
                    <div>
                      <h3 className="font-bold text-slate-200 tracking-wide">{prayer}</h3>
                      <p className="text-xs text-slate-500 mt-0.5">Islamic Twilight</p>
                    </div>
                    
                    {/* Modern Micro-interaction Toggle Switch */}
                    <button
                      onClick={() => toggleAlarmSetting(prayer)}
                      aria-label={`Toggle alarm for ${prayer}`}
                      className={`w-10 h-6 flex items-center rounded-full p-1 transition-all duration-300 focus:outline-none ${
                        active ? 'bg-emerald-500' : 'bg-slate-800'
                      }`}
                    >
                      <div className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-all duration-300 ${
                        active ? 'translate-x-4' : 'translate-x-0'
                      }`} />
                    </button>
                  </div>

                  <div className="flex items-baseline gap-1.5">
                    <span className="text-xl font-bold font-mono text-slate-100">{displayTime.split(' ')[0]}</span>
                    <span className="text-xs font-semibold uppercase text-slate-400">{displayTime.split(' ')[1]}</span>
                  </div>

                  <div className="flex items-center gap-1.5 text-[11px] font-medium mt-1">
                    {active ? (
                      <span className="text-emerald-400 flex items-center gap-1">
                        <Bell className="w-3 h-3" /> Alarm Armed
                      </span>
                    ) : (
                      <span className="text-slate-500 flex items-center gap-1">
                        <BellOff className="w-3 h-3" /> Muted
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* --- DIAGNOSTICS & SYSTEM SOUND TESTS --- */}
        <div className="bg-slate-900/30 border border-slate-900 p-4 rounded-xl flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Volume2 className="w-4 h-4 text-slate-400" />
            <div className="text-center sm:text-left">
              <p className="text-xs font-semibold text-slate-300">Run Hardware Audio Test Diagnostics</p>
              <p className="text-[11px] text-slate-500">Safeguards functionality by testing audio triggers before actual prayer timelines.</p>
            </div>
          </div>
          <button
            onClick={testAudio}
            className="w-full sm:w-auto bg-slate-800 hover:bg-slate-700 active:scale-95 text-slate-200 text-xs font-medium px-4 py-2 rounded-lg transition-all flex items-center justify-center gap-2 border border-slate-700/60 cursor-pointer"
          >
            <span>Trigger 3s Test Tone</span>
          </button>
        </div>
      </main>

      {/* --- FOOTER STATEMENT --- */}
      <footer className="border-t border-slate-900 text-center py-4 text-xs text-slate-600 bg-slate-950">
        © {currentTime.getFullYear()} Pakistan Prayer Tracking Ecosystem. Calculated dynamically utilizing Umm Al-Qura parameters.
      </footer>

      {/* --- REUSABLE SUCCESS TOAST --- */}
      {showToast && (
        <div className="fixed bottom-6 right-6 z-50 bg-emerald-500 text-slate-950 font-bold px-5 py-3 rounded-xl shadow-2xl flex items-center gap-3 animate-bounce border border-emerald-400">
          <CheckCircle2 className="w-5 h-5" />
          <div>
            <p className="text-sm font-black">Namaz Mubarak!</p>
            <p className="text-[11px] opacity-90 font-normal">Alarm neutralized successfully. Stand up for prayer.</p>
          </div>
        </div>
      )}

      {/* --- CRITICAL ANTI-SNOOZE LOCK SCREEN MODAL --- */}
      {isAlarmRinging && (
        <div className="fixed inset-0 bg-slate-950/98 backdrop-blur-xl z-50 flex flex-col items-center justify-center p-4 animate-fadeIn">
          <div className="max-w-md w-full text-center space-y-6">
            
            {/* Alarm Headings */}
            <div className="space-y-2 animate-pulse">
              <div className="inline-flex p-4 rounded-full bg-rose-500/10 text-rose-400 border border-rose-500/20 mb-2">
                <VolumeX className="w-10 h-10 animate-spin" />
              </div>
              <h2 className="text-3xl font-black tracking-tight text-slate-100">
                WAKE UP! IT'S {activeAlarmPrayer.toUpperCase()} TIME
              </h2>
              <p className="text-sm text-slate-400 max-w-xs mx-auto">
                The alarm will loop continuously until you process the mental awareness validation below.
              </p>
            </div>

            {/* Arithmetic Prompt Card */}
            <div className={`bg-slate-900 border p-6 rounded-2xl shadow-2xl transition-all ${
              mathError ? 'border-rose-500 animate-shake bg-rose-950/20' : 'border-slate-800'
            }`}>
              <div className="mb-4">
                <span className="text-[10px] uppercase font-bold tracking-widest text-slate-500">
                  Anti-Snooze Awakening Verification
                </span>
                <p className="text-3xl font-mono font-black text-emerald-400 my-3 tracking-wider">
                  {mathProblem.question} = ?
                </p>
              </div>

              <form onSubmit={handleVerifyMathAnswer} className="space-y-3">
                <input 
                  type="number"
                  required
                  autoFocus
                  value={userAnswer}
                  onChange={(e) => setUserAnswer(e.target.value)}
                  placeholder="Input calculated integer..."
                  className="w-full bg-slate-950 border border-slate-800 text-center text-xl font-mono font-bold rounded-xl py-3 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 text-slate-100"
                />
                
                <button
                  type="submit"
                  className="w-full py-3 px-4 bg-emerald-500 hover:bg-emerald-400 active:scale-[0.99] text-slate-950 font-bold text-sm rounded-xl transition-all shadow-lg flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>Turn Off Alarm</span>
                </button>
              </form>

              {mathError && (
                <p className="text-xs text-rose-400 font-semibold mt-3 flex items-center justify-center gap-1 animate-pulse">
                  ❌ Calculation incorrect. Core sleep bypass rejected. Try again.
                </p>
              )}
            </div>

            {/* Manual problem-swap contingency */}
            <button 
              onClick={generateMathProblem}
              className="text-xs text-slate-500 hover:text-slate-400 flex items-center justify-center gap-1 mx-auto transition-colors"
            >
              <RotateCcw className="w-3 h-3" /> Change math equation
            </button>

          </div>
        </div>
      )}

    </div>
  );
}