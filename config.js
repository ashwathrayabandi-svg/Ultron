/* =====================================================================
   ULTRON OMNI-CORE NEXUS v12.0 — RUNTIME CONFIGURATION
   ===================================================================== */
window.ULTRON_CONFIG = {
    version: '12.0',
    nemotronEndpoint: '/api/chat',
    nemotronHealthEndpoint: '/api/health',
    nemotronModel: 'nvidia/nemotron-3.5-super-vl:free',
    appTitle: 'ULTRON OMNI-CORE NEXUS',
    defaultSlots: [
        {
            id: 'nemotron-server',
            name: 'NVIDIA Nemotron 3.5 Super VL (Server Route)',
            shortName: 'NEMOTRON',
            type: 'server',
            endpoint: '/api/chat',
            model: 'nvidia/nemotron-3.5-super-vl:free',
            apiKey: '',
            enabled: true,
            vision: true,
            description: 'Primary OpenRouter free-tier vision + reasoning route via your backend.'
        },
        {
            id: 'openrouter-direct',
            name: 'OpenRouter Direct (Nemotron 3.5 Super VL Free)',
            shortName: 'NEMOTRON-OR',
            type: 'openai',
            endpoint: 'https://openrouter.ai/api/v1/chat/completions',
            model: 'nvidia/nemotron-3.5-super-vl:free',
            apiKey: '',
            enabled: true,
            vision: true,
            description: 'Direct browser connection using your free OpenRouter API key (sk-or-v1-...).'
        },
        {
            id: 'openrouter-nemotron-ultra',
            name: 'OpenRouter Backup (Nemotron 3 Ultra Free)',
            shortName: 'NEMOTRON-3U',
            type: 'openai',
            endpoint: 'https://openrouter.ai/api/v1/chat/completions',
            model: 'nvidia/nemotron-3-ultra-550b-a55b:free',
            apiKey: '',
            enabled: true,
            vision: false,
            description: 'Free NVIDIA 550B reasoning backup via OpenRouter (shares your OpenRouter key if left blank).'
        },
        {
            id: 'gemini-openai',
            name: 'Google Gemini (OpenAI Compatible)',
            shortName: 'GEMINI',
            type: 'openai',
            endpoint: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
            model: 'gemini-2.5-flash',
            apiKey: '',
            enabled: false,
            vision: true,
            description: 'Multimodal backup core powered by Google AI Studio key.'
        },
        {
            id: 'groq-backup',
            name: 'Groq LPU Fast Backup',
            shortName: 'GROQ',
            type: 'openai',
            endpoint: 'https://api.groq.com/openai/v1/chat/completions',
            model: 'llama-3.3-70b-versatile',
            apiKey: '',
            enabled: false,
            vision: false,
            description: 'Ultra-low-latency text failover core.'
        }
    ]
};
