import React, { useState, useEffect, useCallback } from 'react';
import { Box, List, ListItem, ListItemButton, ListItemText, Typography, Divider, CircularProgress, Button, Alert } from '@mui/material';
import AddCommentIcon from '@mui/icons-material/AddComment';
import ChatbotComponent from './ChatbotComponent';

const API_BASE_URL = "http://localhost:8000";

const Chat: React.FC = () => {
    const [sessionList, setSessionList] = useState<string[]>([]);
    const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
    const [isLoading, setIsLoading] = useState<boolean>(true);
    const [userEmail, setUserEmail] = useState<string | null>('test@test.com');

    useEffect(() => {
        const email = localStorage.getItem('user-email');
        setUserEmail(email);
    }, []);

    const fetchSessions = useCallback(async () => {
        const email = localStorage.getItem('user-email');
        if (!email) {
            setIsLoading(false);
            setSessionList([]);
            return;
        }

        setIsLoading(true);
        try {
            const response = await fetch(`${API_BASE_URL}/sessions?user_email=${encodeURIComponent(email)}`);
            if (!response.ok) throw new Error('Failed to fetch sessions');

            const data: string[] = await response.json();
            setSessionList(data);
            
            const lastActiveId = localStorage.getItem('chat_session_id');
            if (lastActiveId && data.includes(lastActiveId)) {
                setActiveSessionId(lastActiveId);
            } else if (data.length > 0) {
                setActiveSessionId(data[0]);
            } else {
                // Logic ส่วนนี้ถูกต้องสำหรับการโหลดครั้งแรก แต่เป็นต้นเหตุของ Loop
                // เราจะแก้ไขโดยการเปลี่ยน handleNewSessionCreated
                handleNewChat();
            }

        } catch (error) {
            console.error("Failed to fetch sessions:", error);
            handleNewChat();
        } finally {
            setIsLoading(false);
        }
    }, []);

    useEffect(() => {
        if (userEmail) {
            fetchSessions();
        } else {
             setIsLoading(false);
        }
    }, [userEmail, fetchSessions]);

    const handleSessionSelect = (sessionId: string) => {
        setActiveSessionId(sessionId);
        localStorage.setItem('chat_session_id', sessionId);
    };

    const handleNewChat = () => {
        setActiveSessionId(null);
        localStorage.removeItem('chat_session_id');
    };

    // --- START: การแก้ไขที่สำคัญ (แก้ Loop) ---
    const handleNewSessionCreated = useCallback((newSessionId: string) => {
        localStorage.setItem('chat_session_id', newSessionId);
        setActiveSessionId(newSessionId);

        // **หัวใจของการแก้ไข:**
        // อัปเดต State ของ sessionList ด้วยตนเอง แทนการเรียก fetchSessions()
        // เพื่อป้องกัน Race Condition และทำให้ UI อัปเดตทันที
        // โดยเพิ่ม session ใหม่เข้าไปด้านบนสุดของ Array
        setSessionList(prevList => {
            // ป้องกันการเพิ่ม session ซ้ำซ้อนหากมีเหตุการณ์เกิดขึ้นเร็วผิดปกติ
            if (prevList.includes(newSessionId)) {
                return prevList;
            }
            return [newSessionId, ...prevList];
        });

        // **ห้ามเรียก fetchSessions() ที่นี่เด็ดขาด**
    }, []); // Dependency array ว่าง เพราะฟังก์ชันนี้ไม่ต้องอ้างอิงถึง state หรือ props ใดๆ
    // --- END: การแก้ไขที่สำคัญ ---

    if (!userEmail) {
        return (
            <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '90vh' }}>
                <Alert severity="error">ไม่พบข้อมูลผู้ใช้ (user-email) ใน localStorage, กรุณาเข้าสู่ระบบ</Alert>
            </Box>
        );
    }
    
    return (
        <Box sx={{ display: 'flex', height: '90vh' }}>
            <Box sx={{
                width: '280px',
                flexShrink: 0,
                borderRight: 1,
                borderColor: 'divider',
                display: 'flex',
                flexDirection: 'column'
            }}>
                <Box sx={{ p: 2, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <Typography variant="h6">ประวัติการสนทนา</Typography>
                </Box>
                <Divider />
                <Button 
                    variant="contained" 
                    startIcon={<AddCommentIcon />} 
                    onClick={handleNewChat}
                    sx={{ m: 2 }}
                >
                    แชทใหม่
                </Button>
                <Divider />
                {isLoading ? (
                    <Box sx={{ display: 'flex', justifyContent: 'center', p: 2 }}><CircularProgress /></Box>
                ) : (
                    <List sx={{ overflowY: 'auto' }}>
                        {sessionList.map((sessionId) => (
                            <ListItem key={sessionId} disablePadding>
                                <ListItemButton
                                    selected={sessionId === activeSessionId}
                                    onClick={() => handleSessionSelect(sessionId)}
                                >
                                    <ListItemText 
                                        primary={`Session ${sessionId.substring(0, 8)}...`}
                                    />
                                </ListItemButton>
                            </ListItem>
                        ))}
                    </List>
                )}
            </Box>

            <Box sx={{ flexGrow: 1, height: '90vh', p: 1, width: 'calc(100vw - 300px)' }}>
                <ChatbotComponent
                    key={activeSessionId || 'new-chat'}
                    sessionId={activeSessionId}
                    userEmail={userEmail}
                    onNewSessionCreated={handleNewSessionCreated}
                />
            </Box>
        </Box>
    );
};

export default Chat;