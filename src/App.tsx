import React, { useState, useRef, useEffect } from 'react';
import { 
  Upload, 
  FileText, 
  CheckCircle2, 
  AlertCircle, 
  Download, 
  Settings, 
  Users,
  RefreshCw,
  Trash2,
  ExternalLink,
  HelpCircle
} from 'lucide-react';
import Papa from 'papaparse';
import { jsPDF } from 'jspdf';
import JSZip from 'jszip';
import { saveAs } from 'file-saver';
import { motion, AnimatePresence } from 'motion/react';
import { cn } from './lib/utils';
import { Participant, TemplateConfig } from './types';

export default function App() {
  const [template, setTemplate] = useState<TemplateConfig | null>(null);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [activeTab, setActiveTab] = useState<'template' | 'participants'>('template');
  const [previewName, setPreviewName] = useState('Sakthi Ganesh S');
  const [bulkNames, setBulkNames] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  
  const SAMPLE_TEMPLATES = [
    {
      id: 'modern',
      name: 'Modern Professional',
      url: 'https://images.unsplash.com/photo-1589330273594-fade1ee91647?q=80&w=2000&auto=format&fit=crop',
      config: { nameX: 1000, nameY: 650, fontSize: 80, fontColor: '#1a1a1a', fontFamily: 'serif' }
    },
    {
      id: 'classic',
      name: 'Classic Elegant',
      url: 'https://images.unsplash.com/photo-1578575437130-527eed3abbec?q=80&w=2000&auto=format&fit=crop',
      config: { nameX: 1000, nameY: 700, fontSize: 90, fontColor: '#2c3e50', fontFamily: 'serif' }
    }
  ];

  const loadSampleTemplate = (sample: typeof SAMPLE_TEMPLATES[0]) => {
    const newTemplate: TemplateConfig = {
      imageUrl: sample.url,
      ...sample.config
    };
    setTemplate(newTemplate);
    localStorage.setItem('cert_template', JSON.stringify(newTemplate));
  };
  
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const csvInputRef = useRef<HTMLInputElement>(null);

  // Load template from storage if available
  useEffect(() => {
    const savedTemplate = localStorage.getItem('cert_template');
    if (savedTemplate) {
      setTemplate(JSON.parse(savedTemplate));
    }
  }, []);

  // Update preview canvas
  useEffect(() => {
    if (template && canvasRef.current) {
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const img = new Image();
      img.crossOrigin = "anonymous";
      img.src = template.imageUrl;
      img.onload = async () => {
        // Ensure font is loaded
        try {
          await document.fonts.load(`${template.fontSize}px "${template.fontFamily}"`);
        } catch (e) {
          console.warn("Font loading failed, using fallback", e);
        }

        canvas.width = img.width;
        canvas.height = img.height;
        ctx.drawImage(img, 0, 0);
        
        ctx.font = `${template.fontSize}px "${template.fontFamily}"`;
        ctx.fillStyle = template.fontColor;
        ctx.textAlign = 'center';
        ctx.fillText(previewName, template.nameX, template.nameY);
      };
    }
  }, [template, previewName]);

  const handleTemplateUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        const newTemplate: TemplateConfig = {
          imageUrl: event.target?.result as string,
          nameX: 500,
          nameY: 500,
          fontSize: 60,
          fontColor: '#000000',
          fontFamily: 'serif'
        };
        setTemplate(newTemplate);
        localStorage.setItem('cert_template', JSON.stringify(newTemplate));
      };
      reader.readAsDataURL(file);
    }
  };

  const downloadSampleCsv = () => {
    const csvContent = "name\nJohn Doe\nJane Smith";
    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sample_participants.csv';
    a.click();
    window.URL.revokeObjectURL(url);
  };

  const handleBulkNamesChange = (text: string) => {
    setBulkNames(text);
    const names = text.split('\n').map(n => n.trim()).filter(n => n !== '');
    const newParticipants: Participant[] = names.map(name => ({
      name,
      status: 'pending' as const
    }));
    setParticipants(newParticipants);
  };

  const handleCsvUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      // Basic check for CSV or text files
      if (!file.name.toLowerCase().endsWith('.csv') && file.type !== 'text/csv') {
        alert("Please upload a valid .csv file.");
        return;
      }
      
      Papa.parse(file, {
        header: true,
        skipEmptyLines: true,
        transformHeader: (header) => header.trim().toLowerCase(),
        complete: (results) => {
          // Filter out the "UndetectableDelimiter" warning which is often harmless
          const realErrors = results.errors.filter(err => err.code !== 'UndetectableDelimiter');
          
          if (realErrors.length > 0) {
            const errorMessages = realErrors.map(err => {
              const msg = err.message || JSON.stringify(err);
              return `Row ${err.row || 'unknown'}: ${msg}`;
            }).join('\n');
            
            console.error('CSV Parsing Errors:', JSON.stringify(realErrors, null, 2));
            alert(`Error parsing CSV:\n${errorMessages}`);
            
            if (results.data.length === 0) return;
          }

          const data = results.data as any[];
          const newParticipants: Participant[] = data.map(row => {
            // Find name using various common header names
            const name = row.name || row.fullname || row.full_name || row.participant || row['participant name'] || '';
            
            return {
              name: String(name).trim(),
              status: 'pending' as const
            };
          }).filter(p => p.name);

          if (newParticipants.length === 0) {
            alert("No valid participants found in CSV. Please ensure you have a 'name' column.");
          } else {
            setParticipants(newParticipants);
            setBulkNames(newParticipants.map(p => p.name).join('\n'));
          }
        },
        error: (error: any) => {
          console.error('CSV Upload Error:', error);
          const msg = error.message || JSON.stringify(error);
          alert(`Failed to read CSV file: ${msg}`);
        }
      });
    }
  };

  const handleCanvasMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!template || !canvasRef.current) return;
    
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    
    const x = (e.clientX - rect.left) * scaleX;
    const y = (e.clientY - rect.top) * scaleY;
    
    // Check if click is near the name position
    // Since textAlign is center, we check distance from center
    const dist = Math.sqrt(Math.pow(x - template.nameX, 2) + Math.pow(y - template.nameY, 2));
    
    // Allow a 100px radius for grabbing (font size dependent usually)
    if (dist < template.fontSize * 2) {
      setIsDragging(true);
    }
  };

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDragging || !template || !canvasRef.current) return;
    
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    
    const x = Math.round((e.clientX - rect.left) * scaleX);
    const y = Math.round((e.clientY - rect.top) * scaleY);
    
    updateTemplate({ nameX: x, nameY: y });
  };

  const handleCanvasMouseUp = () => {
    setIsDragging(false);
  };

  const generateCertificate = async (participant: Participant): Promise<Blob> => {
    if (!template) throw new Error("No template");
    
    return new Promise((resolve, reject) => {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) return reject("Could not get context");

      const img = new Image();
      img.crossOrigin = "anonymous";
      img.src = template.imageUrl;
      img.onload = async () => {
        // Ensure font is loaded
        try {
          await document.fonts.load(`${template.fontSize}px "${template.fontFamily}"`);
        } catch (e) {
          console.warn("Font loading failed, using fallback", e);
        }

        canvas.width = img.width;
        canvas.height = img.height;
        ctx.drawImage(img, 0, 0);
        
        ctx.font = `${template.fontSize}px "${template.fontFamily}"`;
        ctx.fillStyle = template.fontColor;
        ctx.textAlign = 'center';
        ctx.fillText(participant.name, template.nameX, template.nameY);
        
        const pdf = new jsPDF({
          orientation: canvas.width > canvas.height ? 'landscape' : 'portrait',
          unit: 'px',
          format: [canvas.width, canvas.height]
        });
        
        pdf.addImage(canvas.toDataURL('image/jpeg', 1.0), 'JPEG', 0, 0, canvas.width, canvas.height);
        resolve(pdf.output('blob'));
      };
      img.onerror = () => reject("Image load error");
    });
  };

  const processAll = async () => {
    if (!template || participants.length === 0) return;
    setIsProcessing(true);

    const zip = new JSZip();
    const updatedParticipants = [...participants];
    
    try {
      for (let i = 0; i < updatedParticipants.length; i++) {
        const p = updatedParticipants[i];
        updatedParticipants[i] = { ...p, status: 'generating' };
        setParticipants([...updatedParticipants]);
        
        const pdfBlob = await generateCertificate(p);
        zip.file(`${p.name.replace(/[^a-z0-9]/gi, '_')}.pdf`, pdfBlob);
        
        updatedParticipants[i] = { ...updatedParticipants[i], status: 'completed' };
        setParticipants([...updatedParticipants]);
      }

      const content = await zip.generateAsync({ type: 'blob' });
      saveAs(content, 'certificates.zip');
      alert("All certificates generated and downloaded as ZIP!");
    } catch (error: any) {
      console.error(error);
      alert(`Error: ${error.message}`);
    } finally {
      setIsProcessing(false);
    }
  };

  const updateTemplate = (updates: Partial<TemplateConfig>) => {
    if (template) {
      const newTemplate = { ...template, ...updates };
      setTemplate(newTemplate);
      localStorage.setItem('cert_template', JSON.stringify(newTemplate));
    }
  };

  return (
    <div className="min-h-screen bg-[#E4E3E0] text-[#141414] font-sans selection:bg-[#141414] selection:text-[#E4E3E0]">
      {/* Header */}
      <header className="border-b border-[#141414] p-6 flex justify-between items-center">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-[#141414] rounded-full flex items-center justify-center text-[#E4E3E0]">
            <RefreshCw className={cn("w-6 h-6", isProcessing && "animate-spin")} />
          </div>
          <div>
            <h1 className="text-2xl font-serif italic tracking-tight">CertifyAuto</h1>
            <p className="text-[9px] uppercase tracking-widest text-gray-500 font-medium mt-1 font-mono">By Sakthi Ganesh S CSE(AIML)</p>
          </div>
        </div>
        <div className="flex gap-4 items-center">
          <button 
            onClick={() => setShowHelp(true)}
            className="p-2 hover:bg-[#141414]/5 rounded-full transition-colors"
            title="Help & Deployment"
          >
            <HelpCircle className="w-5 h-5" />
          </button>
          <div className="h-6 w-px bg-[#141414]/20 mx-2" />
          <button 
            onClick={() => setActiveTab('template')}
            className={cn(
              "px-4 py-2 rounded-full border border-[#141414] transition-all",
              activeTab === 'template' ? "bg-[#141414] text-[#E4E3E0]" : "hover:bg-[#141414]/5"
            )}
          >
            Template
          </button>
          <button 
            onClick={() => setActiveTab('participants')}
            className={cn(
              "px-4 py-2 rounded-full border border-[#141414] transition-all",
              activeTab === 'participants' ? "bg-[#141414] text-[#E4E3E0]" : "hover:bg-[#141414]/5"
            )}
          >
            Participants
          </button>
        </div>
      </header>

      {/* Help Modal */}
      <AnimatePresence>
        {showHelp && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-[#141414]/80 backdrop-blur-sm"
            onClick={() => setShowHelp(false)}
          >
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-[#E4E3E0] p-8 rounded-3xl max-w-2xl w-full border border-[#141414] shadow-2xl"
              onClick={e => e.stopPropagation()}
            >
              <div className="flex justify-between items-start mb-6">
                <h2 className="text-3xl font-serif italic">Setup Guide</h2>
                <button onClick={() => setShowHelp(false)} className="p-2 hover:bg-[#141414]/5 rounded-full">
                  <Trash2 className="w-6 h-6 rotate-45" />
                </button>
              </div>
              
              <div className="space-y-6 font-sans">
                <section>
                  <h3 className="text-xs uppercase font-mono tracking-widest opacity-50 mb-2">1. Certificate Template</h3>
                  <p className="text-sm">Upload a high-quality image (JPG/PNG) of your certificate. You can then drag the name placeholder to the desired position.</p>
                </section>

                <section>
                  <h3 className="text-xs uppercase font-mono tracking-widest opacity-50 mb-2">2. CSV Format</h3>
                  <p className="text-sm">Your CSV should have a column named <span className="font-bold">name</span>. You can also include an <span className="font-bold">email</span> column if you plan to use it later.</p>
                </section>

                <section>
                  <h3 className="text-xs uppercase font-mono tracking-widest opacity-50 mb-2">3. Vercel Deployment</h3>
                  <div className="space-y-3">
                    <p className="text-sm">This is a pure client-side Vite application. To deploy:</p>
                    <ol className="text-xs space-y-2 list-decimal list-inside opacity-80">
                      <li>Push your code to a <strong>GitHub</strong> repository.</li>
                      <li>Go to <a href="https://vercel.com" target="_blank" className="underline">Vercel.com</a> and click <strong>"Add New Project"</strong>.</li>
                      <li>Import your repository.</li>
                      <li>Vercel will automatically detect <strong>Vite</strong>. Click <strong>Deploy</strong>.</li>
                    </ol>
                    <p className="text-[10px] italic opacity-60">Note: No environment variables are required for basic functionality.</p>
                  </div>
                </section>
              </div>

              <button 
                onClick={() => setShowHelp(false)}
                className="w-full mt-8 py-4 bg-[#141414] text-[#E4E3E0] rounded-full font-medium hover:scale-[1.02] transition-transform"
              >
                Got it
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <main className="max-w-7xl mx-auto p-6">
        <AnimatePresence mode="wait">
          {activeTab === 'template' ? (
            <motion.div 
              key="template"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="grid grid-cols-1 lg:grid-cols-3 gap-8"
            >
              {/* Editor Controls */}
              <div className="space-y-6">
                <div className="bg-white/50 backdrop-blur-sm p-6 rounded-2xl border border-[#141414]/10">
                  <h2 className="text-xs uppercase tracking-widest opacity-50 mb-4 font-mono">Template Settings</h2>
                  
                  <div className="space-y-4">
                    <div className="flex gap-2">
                      <button 
                        onClick={() => fileInputRef.current?.click()}
                        className={cn(
                          "flex-1 flex items-center justify-center gap-2 p-4 border-2 border-dashed rounded-xl transition-all group",
                          template ? "border-[#141414]/10 hover:border-[#141414]/30" : "border-[#141414]/20 hover:border-[#141414]"
                        )}
                      >
                        <Upload className="w-5 h-5 group-hover:scale-110 transition-transform" />
                        <span>{template ? 'Change Template' : 'Upload Template'}</span>
                      </button>
                      {template && (
                        <button 
                          onClick={() => {
                            setTemplate(null);
                            localStorage.removeItem('cert_template');
                          }}
                          className="p-4 border-2 border-[#141414]/10 rounded-xl hover:bg-red-50 hover:border-red-200 hover:text-red-500 transition-all group"
                          title="Delete Template"
                        >
                          <Trash2 className="w-5 h-5 group-hover:scale-110 transition-transform" />
                        </button>
                      )}
                    </div>
                    <input 
                      type="file" 
                      ref={fileInputRef} 
                      className="hidden" 
                      accept="image/*" 
                      onChange={handleTemplateUpload} 
                    />

                    {template && (
                      <div className="space-y-4 pt-4 border-t border-[#141414]/10">
                        <div>
                          <label className="text-[10px] uppercase opacity-50 font-mono">Preview Name</label>
                          <input 
                            type="text" 
                            value={previewName}
                            onChange={(e) => setPreviewName(e.target.value)}
                            className="w-full bg-transparent border-b border-[#141414] py-2 focus:outline-none"
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                          <div>
                            <label className="text-[10px] uppercase opacity-50 font-mono">X Position</label>
                            <input 
                              type="number" 
                              value={isNaN(template.nameX) ? '' : template.nameX}
                              onChange={(e) => {
                                const val = parseInt(e.target.value);
                                updateTemplate({ nameX: isNaN(val) ? 0 : val });
                              }}
                              className="w-full bg-transparent border-b border-[#141414] py-2 focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="text-[10px] uppercase opacity-50 font-mono">Y Position</label>
                            <input 
                              type="number" 
                              value={isNaN(template.nameY) ? '' : template.nameY}
                              onChange={(e) => {
                                const val = parseInt(e.target.value);
                                updateTemplate({ nameY: isNaN(val) ? 0 : val });
                              }}
                              className="w-full bg-transparent border-b border-[#141414] py-2 focus:outline-none"
                            />
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                          <div className="space-y-2">
                            <label className="text-[10px] uppercase opacity-50 font-mono flex justify-between">
                              <span>Font Size</span>
                              <span className="font-bold">{template.fontSize}px</span>
                            </label>
                            <div className="flex gap-4 items-center">
                              <input 
                                type="range" 
                                min="10"
                                max="300"
                                value={template.fontSize}
                                onChange={(e) => updateTemplate({ fontSize: parseInt(e.target.value) })}
                                className="flex-1 accent-[#141414]"
                              />
                              <input 
                                type="number" 
                                value={isNaN(template.fontSize) ? '' : template.fontSize}
                                onChange={(e) => {
                                  const val = parseInt(e.target.value);
                                  updateTemplate({ fontSize: isNaN(val) ? 0 : val });
                                }}
                                className="w-16 bg-transparent border-b border-[#141414] py-1 focus:outline-none text-right text-sm"
                              />
                            </div>
                          </div>
                          <div>
                            <label className="text-[10px] uppercase opacity-50 font-mono">Font Color</label>
                            <input 
                              type="color" 
                              value={template.fontColor}
                              onChange={(e) => updateTemplate({ fontColor: e.target.value })}
                              className="w-full h-10 bg-transparent border-none cursor-pointer"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="text-[10px] uppercase opacity-50 font-mono">Font Family</label>
                          <select 
                            value={template.fontFamily}
                            onChange={(e) => updateTemplate({ fontFamily: e.target.value })}
                            className="w-full bg-transparent border-b border-[#141414] py-2 focus:outline-none text-sm"
                          >
                            <option value="serif">Classic Serif</option>
                            <option value="sans-serif">Modern Sans</option>
                            <option value="Playfair Display">Playfair Display (Elegant)</option>
                            <option value="Libre Baskerville">Libre Baskerville (Traditional)</option>
                            <option value="Cinzel">Cinzel (Decorative)</option>
                            <option value="Montserrat">Montserrat (Clean)</option>
                            <option value="Great Vibes">Great Vibes (Script)</option>
                          </select>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                <div className="bg-white/50 backdrop-blur-sm p-6 rounded-2xl border border-[#141414]/10">
                  <h2 className="text-xs uppercase tracking-widest opacity-50 mb-4 font-mono">Bulk Names</h2>
                  <div className="space-y-4">
                    <div>
                      <label className="text-[10px] uppercase opacity-50 font-mono">Enter names (one per line)</label>
                      <textarea 
                        value={bulkNames}
                        onChange={(e) => handleBulkNamesChange(e.target.value)}
                        className="w-full bg-transparent border border-[#141414]/20 rounded-lg p-3 focus:outline-none text-sm min-h-[200px] resize-none focus:border-[#141414] transition-colors"
                        placeholder="John Doe&#10;Jane Smith&#10;..."
                      />
                    </div>
                    <p className="text-[10px] opacity-50 italic">Or use the "Participants" tab to upload a CSV file.</p>
                  </div>
                </div>

                <div className="bg-[#141414] text-[#E4E3E0] p-6 rounded-2xl">
                  <h3 className="font-serif italic text-lg mb-2">Ready to generate?</h3>
                  <p className="text-sm opacity-70 mb-4">Once you've positioned the name correctly and added your participants, click below to generate all certificates.</p>
                  <button 
                    onClick={processAll}
                    disabled={isProcessing || participants.length === 0 || !template}
                    className="w-full py-3 bg-[#E4E3E0] text-[#141414] rounded-full font-medium hover:scale-[1.02] transition-transform flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    {isProcessing ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                    {isProcessing ? 'Generating...' : 'Generate & Download ZIP'}
                  </button>
                </div>
              </div>

              {/* Preview Area */}
              {template ? (
                <div className="lg:col-span-2">
                  <div className="bg-white rounded-2xl border border-[#141414]/10 overflow-hidden shadow-2xl">
                    <div className="p-4 border-b border-[#141414]/5 flex justify-between items-center bg-[#F8F7F4]">
                      <span className="text-[10px] uppercase tracking-widest font-mono opacity-50">Live Preview</span>
                      <div className="flex gap-2">
                        <div className="w-2 h-2 rounded-full bg-red-400" />
                        <div className="w-2 h-2 rounded-full bg-yellow-400" />
                        <div className="w-2 h-2 rounded-full bg-green-400" />
                      </div>
                    </div>
                    <div className="relative aspect-video bg-[#F0F0F0] flex items-center justify-center overflow-auto p-8">
                      <div className="relative cursor-move group">
                        <canvas 
                          ref={canvasRef} 
                          className={cn(
                            "max-w-full h-auto shadow-lg bg-white transition-shadow",
                            isDragging ? "shadow-2xl ring-2 ring-indigo-500/50" : "hover:shadow-xl"
                          )}
                          style={{ maxHeight: '70vh' }}
                          onMouseDown={handleCanvasMouseDown}
                          onMouseMove={handleCanvasMouseMove}
                          onMouseUp={handleCanvasMouseUp}
                          onMouseLeave={handleCanvasMouseUp}
                        />
                        {!isDragging && (
                          <div className="absolute inset-0 flex items-center justify-center opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity">
                            <div className="bg-indigo-600 text-white px-4 py-2 rounded-full text-xs font-medium shadow-lg">
                              Drag to position name
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="lg:col-span-2 flex items-center justify-center bg-[#141414]/5 rounded-2xl border-2 border-dashed border-[#141414]/10 min-h-[500px]">
                  <div className="text-center space-y-6 max-w-md px-6">
                    <div className="w-20 h-20 bg-[#141414]/5 rounded-full flex items-center justify-center mx-auto">
                      <FileText className="w-10 h-10 opacity-20" />
                    </div>
                    <div className="space-y-2">
                      <p className="font-serif italic text-2xl opacity-40">No Template Selected</p>
                      <p className="text-xs uppercase tracking-widest opacity-30 font-mono">Upload your own or try a sample below</p>
                    </div>
                    
                    <div className="grid grid-cols-2 gap-4">
                      {SAMPLE_TEMPLATES.map(sample => (
                        <button
                          key={sample.id}
                          onClick={() => loadSampleTemplate(sample)}
                          className="group relative aspect-[4/3] rounded-xl overflow-hidden border border-[#141414]/10 hover:border-[#141414] transition-all"
                        >
                          <img 
                            src={sample.url} 
                            alt={sample.name}
                            className="w-full h-full object-cover opacity-50 group-hover:opacity-100 transition-opacity"
                            referrerPolicy="no-referrer"
                          />
                          <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                            <span className="text-[10px] text-white uppercase font-mono tracking-tighter">Use {sample.name}</span>
                          </div>
                        </button>
                      ))}
                    </div>

                    <div className="pt-4">
                      <button 
                        onClick={() => fileInputRef.current?.click()}
                        className="px-8 py-3 bg-[#141414] text-[#E4E3E0] rounded-full text-xs uppercase tracking-widest hover:scale-105 transition-transform shadow-xl"
                      >
                        Upload My Own
                      </button>
                    </div>
                  </div>
                </div>
              )}

            </motion.div>
          ) : (
            <motion.div 
              key="participants"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -20 }}
              className="space-y-6"
            >
              <div className="flex justify-between items-end">
                <div>
                  <h2 className="text-3xl font-serif italic">Participant List</h2>
                  <p className="opacity-50">Manage your certificate recipients</p>
                </div>
                <div className="flex gap-3">
                  <button 
                    onClick={downloadSampleCsv}
                    className="flex items-center gap-2 px-4 py-3 border border-[#141414]/10 rounded-full hover:bg-[#F8F7F4] transition-all text-xs opacity-70"
                  >
                    <Download className="w-3 h-3" /> Sample CSV
                  </button>
                  <button 
                    onClick={() => csvInputRef.current?.click()}
                    className="flex items-center gap-2 px-6 py-3 border border-[#141414] rounded-full hover:bg-[#141414] hover:text-[#E4E3E0] transition-all"
                  >
                    <Upload className="w-4 h-4" /> Import CSV
                  </button>
                  <input 
                    type="file" 
                    ref={csvInputRef} 
                    className="hidden" 
                    accept=".csv" 
                    onChange={handleCsvUpload} 
                  />
                  <button 
                    onClick={processAll}
                    disabled={isProcessing || participants.length === 0 || !template}
                    className="flex items-center gap-2 px-8 py-3 bg-[#141414] text-[#E4E3E0] rounded-full hover:scale-105 transition-all disabled:opacity-50 disabled:scale-100"
                  >
                    {isProcessing ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                    {isProcessing ? 'Generating...' : 'Generate & Download ZIP'}
                  </button>
                </div>
              </div>

              {!template && (
                <div className="bg-amber-50 border border-amber-200 p-4 rounded-xl flex items-center gap-3 text-amber-800">
                  <AlertCircle className="w-5 h-5 flex-shrink-0" />
                  <p className="text-sm">You need to upload a certificate template in the <strong>Template</strong> tab before you can generate certificates.</p>
                </div>
              )}

              <div className="bg-white rounded-2xl border border-[#141414] overflow-hidden">
                <div className="grid grid-cols-[40px_1fr_1fr] p-4 border-b border-[#141414] bg-[#F8F7F4]">
                  <span className="text-[10px] uppercase font-mono opacity-50">#</span>
                  <span className="text-[10px] uppercase font-mono opacity-50">Name</span>
                  <span className="text-[10px] uppercase font-mono opacity-50">Status</span>
                </div>
                
                <div className="divide-y divide-[#141414]/10 max-h-[60vh] overflow-y-auto">
                  {participants.length > 0 ? (
                    participants.map((p, i) => (
                      <div key={i} className="grid grid-cols-[40px_1fr_1fr] p-4 items-center hover:bg-[#141414]/5 transition-colors">
                        <span className="font-mono text-xs opacity-50">{i + 1}</span>
                        <span className="font-medium">{p.name}</span>
                        <div className="flex flex-col gap-1">
                          <div className="flex items-center gap-2">
                            {p.status === 'pending' && <div className="w-2 h-2 rounded-full bg-gray-300" />}
                            {p.status === 'generating' && <RefreshCw className="w-3 h-3 animate-spin text-blue-500" />}
                            {p.status === 'completed' && <CheckCircle2 className="w-4 h-4 text-green-500" />}
                            {p.status === 'failed' && (
                              <div className="flex items-center gap-1 text-red-500">
                                <AlertCircle className="w-4 h-4" />
                                <span className="text-[10px] uppercase font-bold">Error</span>
                              </div>
                            )}
                            <span className={cn(
                              "text-[10px] uppercase font-bold tracking-wider",
                              p.status === 'completed' ? "text-green-600" : 
                              p.status === 'failed' ? "text-red-600" : "opacity-50"
                            )}>
                              {p.status}
                            </span>
                          </div>
                          {p.error && (
                            <p className="text-[9px] text-red-500 leading-tight max-w-[150px] truncate" title={p.error}>
                              {p.error}
                            </p>
                          )}
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="p-12 text-center opacity-30">
                      <Users className="w-12 h-12 mx-auto mb-4" />
                      <p className="font-serif italic">No participants added yet. Use the bulk input or upload a CSV.</p>
                    </div>
                  )}
                </div>
              </div>

              {participants.length > 0 && (
                <div className="flex justify-between items-center px-4">
                  <div className="flex gap-4 text-xs font-mono opacity-50">
                    <span>Total: {participants.length}</span>
                    <span>Completed: {participants.filter(p => p.status === 'completed').length}</span>
                    <span>Failed: {participants.filter(p => p.status === 'failed').length}</span>
                  </div>
                  <button 
                    onClick={() => setParticipants([])}
                    className="text-xs flex items-center gap-1 text-red-500 hover:underline"
                  >
                    <Trash2 className="w-3 h-3" /> Clear List
                  </button>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Footer / Status Bar */}
      <footer className="fixed bottom-0 left-0 right-0 bg-[#141414] text-[#E4E3E0] py-2 px-6 flex justify-between items-center text-[10px] uppercase tracking-[0.2em] font-mono">
        <div className="flex items-center gap-4">
          <span>System Status: Online</span>
        </div>
        <div className="flex items-center gap-4">
          <span className="text-gray-400 font-medium">Designed & Developed by Sakthi Ganesh S CSE(AIML)</span>
          <span className="opacity-30">|</span>
          <span>v1.0.0</span>
        </div>
      </footer>
    </div>
  );
}
