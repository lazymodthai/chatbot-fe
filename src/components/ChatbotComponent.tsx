// src/ChatbotComponent.tsx

import React, { useState, useEffect, useRef } from 'react';
import {
  Box, TextField, List, ListItem, ListItemText,
  Paper, Typography, CircularProgress, Alert, IconButton, Tooltip,
  Button
} from '@mui/material';
import { 
  Send as SendIcon, CloudUpload as CloudUploadIcon, Psychology as PsychologyIcon, 
  Edit as EditIcon, Save as SaveIcon, Cancel as CancelIcon,
  ThumbUp as ThumbUpIcon, ThumbDown as ThumbDownIcon // --- START: Import Rating Icons ---
} from '@mui/icons-material';
import ReactMarkdown from 'react-markdown';

const markdownStyles = {
  p: { marginTop: 0, marginBottom: '0.5em' },
  ul: { paddingLeft: '20px', margin: '0.5em 0' },
  li: { marginBottom: '0.25em' },
  a: { color: 'inherit', textDecoration: 'underline', '&:hover': { textDecoration: 'none' } },
  strong: { fontWeight: 600 },
};

interface ChatbotComponentProps {
  sessionId: string | null;
  userEmail: string | null;
  onNewSessionCreated: (newSessionId: string) => void;
  websocketUrl?: string;
  apiBaseUrl?: string;
}

interface Message {
  sender: 'user' | 'ai';
  text: string;
}

interface StatusMessage {
  text: string;
  type: "error" | "success" | "info" | "warning";
}

interface WebSocketData {
  type: 'hello' | 'answer' | 'status';
  message?: string;
  answer?: string;
  session_id?: string;
}

const DEFAULT_WEBSOCKET_URL = "ws://localhost:8000/ws";
const DEFAULT_API_BASE_URL = "http://localhost:8000";

const ChatbotComponent = ({
  sessionId, userEmail, onNewSessionCreated, websocketUrl = DEFAULT_WEBSOCKET_URL, apiBaseUrl = DEFAULT_API_BASE_URL
} : ChatbotComponentProps) => {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState<string>('');
  const [statusMessage, setStatusMessage] = useState<StatusMessage>({ text: '', type: 'info' });
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [editingMessageIndex, setEditingMessageIndex] = useState<number | null>(null);
  const [editedText, setEditedText] = useState<string>('');
  
  // --- START: State for rating ---
  const [ratingMessageIndex, setRatingMessageIndex] = useState<number | null>(null);
  // --- END: State for rating ---


  const ws = useRef<WebSocket | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 100);
  }, [messages]);

  const fetchHistory = async (sid: string, helloMessage: string) => {
    try {
      const response = await fetch(`${apiBaseUrl}/history/${sid}`);
      if (!response.ok) throw new Error('Failed to fetch history');
      const historyMessages: Message[] = await response.json();
      setMessages(historyMessages.length > 0 ? historyMessages : [{ sender: 'ai', text: helloMessage }]);
    } catch (error) {
      console.error("Error fetching history:", error);
      setMessages([{ sender: 'ai', text: helloMessage }]);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (!userEmail) {
      setStatusMessage({ text: 'ไม่สามารถเชื่อมต่อได้: ไม่พบข้อมูลผู้ใช้', type: 'error' });
      setIsLoading(false);
      return;
    }
    const params = new URLSearchParams();
    if (sessionId) params.append('session_id', sessionId);
    params.append('user_email', userEmail);
    const fullWebsocketUrl = `${websocketUrl}?${params.toString()}`;
    ws.current = new WebSocket(fullWebsocketUrl);
    setMessages([]);
    setIsLoading(true);
    ws.current.onopen = () => {
      console.log(`WebSocket connected for session: ${sessionId || 'NEW'}, user: ${userEmail}`)
      setStatusMessage({ text: 'WebSocket connected', type: 'success' });
    };
    ws.current.onclose = (event) => {
      console.log("WebSocket disconnected", event.reason);
      if (event.code === 4001) setStatusMessage({ text: `ตัดการเชื่อมต่อ: ${event.reason}`, type: 'error' });
      else if (!statusMessage.text.includes('ตัด')) setStatusMessage({ text: 'การเชื่อมต่อถูกตัด, กรุณารีเฟรชหน้าจอ', type: 'error' });
    };
    ws.current.onmessage = (event: MessageEvent) => {
      const data: WebSocketData = JSON.parse(event.data);
      if (data.type === 'hello' && data.message && data.session_id) {
        const receivedSessionId = data.session_id;
        if (!sessionId) {
            onNewSessionCreated(receivedSessionId);
            setMessages([{ sender: 'ai', text: data.message }]);
            setIsLoading(false);
        } else {
            fetchHistory(receivedSessionId, data.message);
        }
      } else if (data.type === 'answer' && data.answer) {
        setIsLoading(false);
        setMessages((prev) => [...prev, { sender: 'ai', text: data.answer! }]);
      } else if (data.type === 'status' && data.message) {
        setStatusMessage({ text: data.message, type: 'success' });
        setTimeout(() => setStatusMessage({ text: '', type: 'info' }), 4000);
      }
    };
    return () => ws.current?.close();
  }, [sessionId, userEmail, websocketUrl, apiBaseUrl, onNewSessionCreated]);

  const handleSendMessage = (): void => {
    if (input.trim() && ws.current?.readyState === WebSocket.OPEN) {
      setIsLoading(true);
      const userMessage: Message = { sender: 'user', text: input };
      setMessages((prev) => [...prev, userMessage]);
      ws.current.send(JSON.stringify({ type: 'question', text: input }));
      setInput('');
    }
  };

  const handleTrainWithText = async (): Promise<void> => {
    if (!input.trim()) return;
    setIsLoading(true);
    setStatusMessage({ text: 'กำลังส่งข้อมูลให้ AI เรียนรู้...', type: 'info' });
    try {
      const response = await fetch(`${apiBaseUrl}/add-text/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: input }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'เกิดข้อผิดพลาด');
      setStatusMessage({ text: result.info, type: 'success' });
    } catch (error) {
      setStatusMessage({ text: `เกิดข้อผิดพลาด: ${(error as Error).message}`, type: 'error' });
    } finally {
      setIsLoading(false);
      setInput('');
      setTimeout(() => setStatusMessage({ text: '', type: 'info' }), 4000);
    }
  };

  const handleFileUpload = async (event: React.ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = event.target.files?.[0];
    if (!file) return;
    const formData = new FormData();
    formData.append('file', file);
    setIsLoading(true);
    setStatusMessage({ text: `กำลังอัปโหลดและเรียนรู้ไฟล์: ${file.name}...`, type: 'info' });
    try {
      const response = await fetch(`${apiBaseUrl}/uploadfile/`, {
        method: 'POST',
        body: formData,
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'File upload failed');
      setStatusMessage({ text: result.info, type: 'success' });
    } catch (error) {
      setStatusMessage({ text: `Error: ${(error as Error).message}`, type: 'error' });
    } finally {
      setIsLoading(false);
      setTimeout(() => setStatusMessage({ text: '', type: 'info' }), 4000);
    }
    event.target.value = '';
  };

  const handleKeyPress = (event: React.KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === 'Enter' && !isLoading) handleSendMessage();
  };

  const handleStartEditing = (index: number, text: string) => {
    setEditingMessageIndex(index);
    setEditedText(text);
  };

  const handleCancelEditing = () => {
    setEditingMessageIndex(null);
    setEditedText('');
  };

  const handleSaveCorrection = async () => {
    if (editingMessageIndex === null) return;
    
    const originalQuestion = messages[editingMessageIndex - 1]?.text;
    if (!originalQuestion) {
      setStatusMessage({ text: 'ไม่พบคำถามเดิม ไม่สามารถบันทึกได้', type: 'error' });
      return;
    }
    
    const correctedAnswer = editedText;
    
    setStatusMessage({ text: 'กำลังบันทึกคำตอบที่ถูกต้อง...', type: 'info' });
    try {
      const response = await fetch(`${apiBaseUrl}/correct-answer/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: originalQuestion, corrected_answer: correctedAnswer }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'เกิดข้อผิดพลาด');
      
      setMessages(prevMessages => 
        prevMessages.map((msg, index) => 
          index === editingMessageIndex ? { ...msg, text: correctedAnswer } : msg
        )
      );
      
      setStatusMessage({ text: result.info, type: 'success' });
    } catch (error) {
      setStatusMessage({ text: `เกิดข้อผิดพลาด: ${(error as Error).message}`, type: 'error' });
    } finally {
      handleCancelEditing();
      setTimeout(() => setStatusMessage({ text: '', type: 'info' }), 4000);
    }
  };

  // --- START: New handler for rating answers ---
  const handleRateAnswer = async (index: number, rating: 'like' | 'dislike') => {
    setRatingMessageIndex(index); // Show loading indicator
    
    const question = messages[index - 1]?.text;
    const answer = messages[index].text;

    if (!question) {
      setStatusMessage({ text: 'Error: Could not find the original question to rate.', type: 'error' });
      setRatingMessageIndex(null);
      return;
    }
    
    try {
      const response = await fetch(`${apiBaseUrl}/rate-answer/`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question, answer, rating, session_id: sessionId }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.detail || 'An unknown error occurred');

      if (rating === 'like') {
        setStatusMessage({ text: result.info, type: 'success' });
      } else if (rating === 'dislike' && result.new_answer) {
        setStatusMessage({ text: 'AI กำลังสร้างคำตอบใหม่...', type: 'info' });
        // Add the new answer from the AI to the chat
        setMessages(prev => [...prev, { sender: 'ai', text: result.new_answer }]);
      }
    } catch (error) {
      setStatusMessage({ text: `Rating failed: ${(error as Error).message}`, type: 'error' });
    } finally {
      setRatingMessageIndex(null); // Hide loading indicator
      setTimeout(() => setStatusMessage({ text: '', type: 'info' }), 4000);
    }
  };
  // --- END: New handler for rating answers ---
  
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%', border: '1px solid', borderColor: 'divider', borderRadius: 2, overflow: 'hidden', bgcolor: 'background.default' }}>
      <Box sx={{ p: 2, borderBottom: 1, borderColor: 'divider', bgcolor: 'background.paper' }}>
        <Typography variant="h6" component="div">
          AI Assistant
          <Typography variant="caption" sx={{ ml: 2, opacity: 0.7 }}>
            Session: {sessionId ? sessionId.substring(0, 8) : 'New Chat...'}
          </Typography>
        </Typography>
      </Box>
      <Box sx={{ flex: 1, p: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
        {statusMessage.text && <Alert severity={statusMessage.type} sx={{ mb: 1, flexShrink: 0 }}>{statusMessage.text}</Alert>}
        <Paper variant="outlined" sx={{ flex: 1, p: 1, overflowY: 'auto', bgcolor: 'action.hover' }}>
          <List>
            {messages.map((msg, index) => (
              <ListItem key={index} sx={{ justifyContent: msg.sender === 'user' ? 'flex-end' : 'flex-start', alignItems: 'flex-start' }}>
                <Box sx={{ maxWidth: '80%' }}>
                  <Paper
                    elevation={2}
                    sx={{
                      p: 1.5,
                      bgcolor: msg.sender === 'user' ? 'primary.main' : 'background.paper',
                      color: msg.sender === 'user' ? 'primary.contrastText' : 'text.primary',
                      borderRadius: msg.sender === 'user' ? '20px 20px 5px 20px' : '20px 20px 20px 5px',
                    }}
                  >
                    {editingMessageIndex === index ? (
                      <Box>
                        <TextField
                          multiline
                          fullWidth
                          variant="standard"
                          value={editedText}
                          onChange={(e) => setEditedText(e.target.value)}
                          sx={{ mb: 1, '& .MuiInputBase-root': { color: msg.sender === 'user' ? 'primary.contrastText' : 'text.primary' } }}
                          autoFocus
                        />
                        <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1 }}>
                          <Button size="small" variant="outlined" color="inherit" onClick={handleCancelEditing} startIcon={<CancelIcon />}>ยกเลิก</Button>
                          <Button size="small" variant="contained" color={msg.sender === 'user' ? 'secondary' : 'primary'} onClick={handleSaveCorrection} startIcon={<SaveIcon />}>บันทึก</Button>
                        </Box>
                      </Box>
                    ) : (
                      <>
                        {msg.sender === 'ai' ? (
                          <ListItemText 
                              primary={<Box sx={markdownStyles}><ReactMarkdown>{msg.text}</ReactMarkdown></Box>} 
                              primaryTypographyProps={{ component: "div" }} 
                          />
                        ) : (
                          <ListItemText primary={msg.text} />
                        )}
                      </>
                    )}
                  </Paper>
                </Box>
                {/* --- START: Add Rating and Edit Buttons for AI messages --- */}
                {msg.sender === 'ai' && editingMessageIndex !== index && (
                  <Box sx={{ display: 'flex', flexDirection: 'column', ml: 1, mt: 1 }}>
                    {ratingMessageIndex === index ? (
                      <CircularProgress size={20} />
                    ) : (
                      <>
                        <Tooltip title="คำตอบนี้มีประโยชน์">
                          <IconButton size="small" onClick={() => handleRateAnswer(index, 'like')}>
                            <ThumbUpIcon fontSize="inherit" />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title="คำตอบนี้ไม่ถูกต้อง">
                          <IconButton size="small" onClick={() => handleRateAnswer(index, 'dislike')}>
                            <ThumbDownIcon fontSize="inherit" />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title="แก้ไขคำตอบนี้">
                          <IconButton size="small" onClick={() => handleStartEditing(index, msg.text)}>
                            <EditIcon fontSize="inherit" />
                          </IconButton>
                        </Tooltip>
                      </>
                    )}
                  </Box>
                )}
                {/* --- END: Add Rating and Edit Buttons for AI messages --- */}
              </ListItem>
            ))}
            {isLoading && !ratingMessageIndex && ( // Also check ratingMessageIndex to avoid double spinners
              <ListItem sx={{ justifyContent: 'flex-start' }}>
                 <Paper
                    elevation={2}
                    sx={{ p: 1.5, bgcolor: 'background.paper', color: 'text.primary', borderRadius: '20px 20px 20px 5px' }}
                  >
                    <CircularProgress size={20} />
                  </Paper>
              </ListItem>
            )}
            <div ref={messagesEndRef} />
          </List>
        </Paper>
      </Box>
      <Box sx={{ p: 1, borderTop: 1, borderColor: 'divider', display: 'flex', gap: 1, alignItems: 'center', bgcolor: 'background.paper' }}>
        <input type="file" ref={fileInputRef} onChange={handleFileUpload} style={{ display: 'none' }} accept=".pdf,.txt,.docx,.xlsx,.xls,.csv" />
        <Tooltip title="สอน AI ด้วยไฟล์">
          <span>
            <IconButton color="primary" onClick={() => fileInputRef.current?.click()} disabled={isLoading}>
                <CloudUploadIcon />
            </IconButton>
          </span>
        </Tooltip>
        <TextField fullWidth variant="outlined" size="small" placeholder="ถามคำถาม หรือป้อนข้อมูลเพื่อสอน..." value={input} onChange={(e: React.ChangeEvent<HTMLInputElement>) => setInput(e.target.value)} onKeyPress={handleKeyPress} disabled={isLoading} />
        <Tooltip title="ส่งคำถาม">
          <span>
            <IconButton color="primary" onClick={handleSendMessage} disabled={isLoading || !input.trim()}>
                <SendIcon />
            </IconButton>
          </span>
        </Tooltip>
        <Tooltip title="สอน AI ด้วยข้อความที่พิมพ์">
          <span>
            <IconButton color="secondary" onClick={handleTrainWithText} disabled={isLoading || !input.trim()}>
                <PsychologyIcon />
            </IconButton>
          </span>
        </Tooltip>
      </Box>
    </Box>
  );
}

export default ChatbotComponent;