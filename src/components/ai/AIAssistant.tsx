import React, { useState, useRef, useEffect } from 'react';
import { useERP } from '../../context/ERPSystem';

interface Message {
    id: string;
    text: string;
    isUser: boolean;
    timestamp: Date;
}

export const AIAssistant: React.FC = () => {
    const [messages, setMessages] = useState<Message[]>([
        {
            id: '1',
            text: '👋 ¡Hola! Soy tu asistente IA. Puedo ayudarte a gestionar:\n\n• 📦 **Inventario** - Crear/consultar productos\n• 🛒 **Ventas** - Registrar ventas\n• 📥 **Compras** - Registrar compras\n• 👥 **Clientes** - Gestionar clientes\n\n¿Qué necesitas hacer hoy?',
            isUser: false,
            timestamp: new Date(),
        },
    ]);
    const [inputText, setInputText] = useState('');
    const [isProcessing, setIsProcessing] = useState(false);
    const { processNaturalLanguage, loading } = useERP();
    const messagesEndRef = useRef<HTMLDivElement>(null);

    const scrollToBottom = () => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    };

    useEffect(() => {
        scrollToBottom();
    }, [messages]);

    const sendMessage = async () => {
        if (!inputText.trim() || isProcessing) return;

        const userMessage: Message = {
            id: Date.now().toString(),
            text: inputText,
            isUser: true,
            timestamp: new Date(),
        };
        setMessages(prev => [...prev, userMessage]);
        setInputText('');
        setIsProcessing(true);

        try {
            const result = await processNaturalLanguage(inputText);
            console.log('Resultado completo:', result);
            const botMessage: Message = {
                id: (Date.now() + 1).toString(),
                text: result.success
                    ? `✅ ${result.data?.message || 'Comando ejecutado exitosamente'}\n\n📊 Resultado: ${JSON.stringify(result.data?.data, null, 2)}`
                    : `❌ ${result.message || 'Error al ejecutar el comando'}`,
                isUser: false,
                timestamp: new Date(),
            };
            setMessages(prev => [...prev, botMessage]);
        } catch (error) {
            const botMessage: Message = {
                id: (Date.now() + 1).toString(),
                text: '❌ Lo siento, ocurrió un error al procesar tu solicitud. Verifica que el backend esté corriendo.',
                isUser: false,
                timestamp: new Date(),
            };
            setMessages(prev => [...prev, botMessage]);
        } finally {
            setIsProcessing(false);
        }
    };

    const handleKeyPress = (e: React.KeyboardEvent) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            sendMessage();
        }
    };

    return (
        <div className="flex flex-col h-full bg-gray-50">
            {/* Header */}
            <div className="bg-gradient-to-r from-purple-600 to-blue-600 text-white p-4">
                <h2 className="text-xl font-bold flex items-center gap-2">
                    🤖 Asistente IA (Gemma)
                </h2>
                <p className="text-sm opacity-90">
                    Procesamiento de lenguaje natural - Comandos en español
                </p>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
                {messages.map((message) => (
                    <div
                        key={message.id}
                        className={`flex ${message.isUser ? 'justify-end' : 'justify-start'}`}
                    >
                        <div
                            className={`max-w-[80%] rounded-lg p-3 ${message.isUser
                                ? 'bg-purple-600 text-white'
                                : 'bg-white border border-gray-200 text-gray-800'
                                }`}
                        >
                            <div className="whitespace-pre-wrap text-sm">{message.text}</div>
                            <div
                                className={`text-xs mt-1 ${message.isUser ? 'text-purple-200' : 'text-gray-400'
                                    }`}
                            >
                                {message.timestamp.toLocaleTimeString()}
                            </div>
                        </div>
                    </div>
                ))}
                {(isProcessing || loading) && (
                    <div className="flex justify-start">
                        <div className="bg-white border border-gray-200 rounded-lg p-3">
                            <div className="flex items-center gap-2">
                                <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce" />
                                <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce delay-100" />
                                <div className="w-2 h-2 bg-gray-400 rounded-full animate-bounce delay-200" />
                                <span className="text-sm text-gray-500 ml-2">Procesando...</span>
                            </div>
                        </div>
                    </div>
                )}
                <div ref={messagesEndRef} />
            </div>

            {/* Input */}
            <div className="border-t border-gray-200 bg-white p-4">
                <div className="flex gap-2">
                    <textarea
                        value={inputText}
                        onChange={(e) => setInputText(e.target.value)}
                        onKeyPress={handleKeyPress}
                        placeholder="Ejemplos: 'crear producto Laptop precio 1500 stock 10', 'mostrar inventario', 'registrar venta de 2 laptops'"
                        className="flex-1 border border-gray-300 rounded-lg p-2 resize-none focus:outline-none focus:ring-2 focus:ring-purple-500"
                        rows={2}
                        disabled={isProcessing || loading}
                    />
                    <button
                        onClick={sendMessage}
                        disabled={!inputText.trim() || isProcessing || loading}
                        className="bg-purple-600 text-white px-4 rounded-lg hover:bg-purple-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                    >
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
                        </svg>
                    </button>
                </div>
                <p className="text-xs text-gray-400 mt-2">
                    💡 La IA procesa lenguaje natural y envía comandos JSON al backend
                </p>
            </div>
        </div>
    );
};