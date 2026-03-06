// Supabase configuration is now handled in js/supabase.js
// window.supabase is available globally

document.addEventListener('DOMContentLoaded', () => {
    initAnimations();
    initPQRModal();
    initLoadingTransitions();
    initDemoTransition();
});

/**
 * Generic Expanding Circle Transition
 */
function playExpandingAnimation(e, redirectUrl, loaderText = "Loading...", color = "#0f1729") {
    if (e && e.preventDefault) e.preventDefault();

    // 1. Get origin position from event target or fallback
    let centerX = window.innerWidth / 2;
    let centerY = window.innerHeight / 2;

    if (e && e.currentTarget && e.currentTarget.getBoundingClientRect) {
        const rect = e.currentTarget.getBoundingClientRect();
        centerX = rect.left + rect.width / 2;
        centerY = rect.top + rect.height / 2;
    } else if (e && e.clientX) {
        centerX = e.clientX;
        centerY = e.clientY;
    }

    // 2. Prevent scroll
    document.body.style.overflow = 'hidden';

    // 3. Create circle overlay
    const circle = document.createElement('div');
    circle.id = 'expanding-circle-overlay';

    // CSS for initial state
    Object.assign(circle.style, {
        position: 'fixed',
        top: `${centerY}px`,
        left: `${centerX}px`,
        width: '10px',
        height: '10px',
        backgroundColor: color,
        borderRadius: '50%',
        transform: 'translate(-50%, -50%) scale(1)',
        transition: 'all 0.3s cubic-bezier(0.16, 1, 0.3, 1)',
        zIndex: '3000',
        pointerEvents: 'none',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center'
    });

    document.body.appendChild(circle);

    // 5. Trigger expansion
    const maxDist = Math.hypot(
        Math.max(centerX, window.innerWidth - centerX),
        Math.max(centerY, window.innerHeight - centerY)
    );

    requestAnimationFrame(() => {
        circle.style.width = `${maxDist * 2.5}px`;
        circle.style.height = `${maxDist * 2.5}px`;
    });

    // 6. Redirect after animation
    if (redirectUrl) {
        setTimeout(() => {
            window.location.href = redirectUrl;
        }, 300);
    }
}

/**
 * Modern Expanding Button Transition
 */
function initDemoTransition() {
    const btn = document.getElementById('try-demo-btn');
    if (!btn) return;

    btn.addEventListener('click', (e) => {
        playExpandingAnimation(e, 'pages/dashboard.html', 'Starting Demo...', '#0f1729');
    });
}

/**
 * Loading Transitions Logic
 */
function initLoadingTransitions() {
    // Intercept internal links for specific pages
    document.addEventListener('click', (e) => {
        const link = e.target.closest('a');
        if (!link) return;

        if (link.id === 'home-btn' || link.getAttribute('href') === '#') return;

        const href = link.getAttribute('href');
        if (href && (href.includes('signIn.html') || href.includes('signUp.html') || href.includes('landing.html') || href === '/')) {
            const target = href === '/' ? 'landing.html' : href;
            const eventMock = {
                preventDefault: () => e.preventDefault(),
                currentTarget: link,
                clientX: e.clientX,
                clientY: e.clientY
            };
            playExpandingAnimation(eventMock, target, "Loading...", '#0f1729');
        }
    });

    // Home button specifically
    const homeBtn = document.getElementById('home-btn');
    if (homeBtn) {
        homeBtn.addEventListener('click', (e) => {
            const eventMock = {
                preventDefault: () => e.preventDefault(),
                currentTarget: homeBtn,
                clientX: e.clientX,
                clientY: e.clientY
            };
            const targetUrl = homeBtn.getAttribute('href') || '../landing.html';
            playExpandingAnimation(eventMock, targetUrl, 'Going Home...', '#0f1729');
        });
    }

    // Forms (Auth mocks -> Real)
    const signInForm = document.getElementById('sign-in-form');
    if (signInForm) {
        signInForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const email = signInForm.querySelector('#email').value;
            const password = signInForm.querySelector('#password').value;
            const btn = signInForm.querySelector('button[type="submit"]');

            try {
                btn.disabled = true;
                btn.innerText = 'Signing in...';

                const { data, error } = await supabaseClient.auth.signInWithPassword({
                    email,
                    password
                });

                if (error) throw error;

                // Success: Show notification and then redirect
                showNotificationModal(
                    "Access Granted",
                    "Welcome back! Your identity has been verified. Redirecting to your dashboard...",
                    "Go to Dashboard",
                    () => {
                        playExpandingAnimation({ preventDefault: () => { }, currentTarget: btn }, 'dashboard.html', 'Preparing Dashboard...', '#0f1729');
                    },
                    "success"
                );
            } catch (err) {
                console.error('Login error:', err);
                showNotificationModal(
                    "Authentication Failed",
                    "Invalid email or password. Please check your credentials and try again.",
                    "Try Again",
                    null,
                    "error"
                );
                btn.disabled = false;
                btn.innerText = 'Sign in';
            }
        });
    }

    const signUpForm = document.getElementById('sign-up-form');
    if (signUpForm) {
        signUpForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const fullName = signUpForm.querySelector('#fullname').value;
            const email = signUpForm.querySelector('#email').value;
            const company = signUpForm.querySelector('#company').value;
            const password = signUpForm.querySelector('#password').value;
            const confirmPassword = signUpForm.querySelector('#confirm-password').value;
            const btn = signUpForm.querySelector('button[type="submit"]');

            if (password !== confirmPassword) {
                alert('Passwords do not match');
                return;
            }

            try {
                btn.disabled = true;
                btn.innerText = 'Creating account...';

                const { data, error } = await supabaseClient.auth.signUp({
                    email,
                    password,
                    options: {
                        data: {
                            full_name: fullName,
                            company_name: company
                        }
                    }
                });

                if (error) throw error;

                // Success: Show notification and then redirect to login
                if (data.user) {
                    showNotificationModal(
                        "Account Created!",
                        "Your workspace has been successfully set up. Please sign in with your credentials to continue.",
                        "Continue to Login",
                        () => {
                            playExpandingAnimation({ preventDefault: () => { }, currentTarget: btn }, 'signIn.html', 'Preparing Login...', '#0f1729');
                        },
                        "success"
                    );
                }
            } catch (err) {
                console.error('Signup error:', err);
                showNotificationModal(
                    "Signup Failed",
                    err.message || "An unexpected error occurred during account creation. Please try again.",
                    "Try Again",
                    null,
                    "error"
                );
                btn.disabled = false;
                btn.innerText = 'Create Workspace';
            }
        });
    }
}

/**
 * iOS-style Entrance Animations
 */
function initAnimations() {
    const observerOptions = {
        threshold: 0.1,
        rootMargin: '0px 0px -50px 0px'
    };

    const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
            if (entry.isIntersecting) {
                entry.target.classList.add('animate-in');
                observer.unobserve(entry.target);
            }
        });
    }, observerOptions);

    document.querySelectorAll('.animate-fluid').forEach(el => {
        observer.observe(el);
    });
}

/**
 * PQRS Modal Logic & Supabase Integration
 */
function initPQRModal() {
    // Create Modal HTML
    const modalHTML = `
        <div id="pqr-modal" class="fixed inset-0 z-[1000] hidden items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm transition-all duration-300 opacity-0">
            <div class="bg-white dark:bg-slate-900 w-full max-w-md rounded-3xl shadow-2xl overflow-hidden transform scale-95 transition-all duration-300 border border-slate-200 dark:border-slate-800">
                <div class="p-6 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center">
                    <h3 class="text-xl font-bold text-primary dark:text-white">Submit a PQRS</h3>
                    <button id="close-pqr-modal" class="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors">
                        <span class="material-symbols-outlined">close</span>
                    </button>
                </div>
                <form id="pqr-form" class="p-6 space-y-4">
                    <div>
                        <label class="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">Your Name</label>
                        <input type="text" name="full_name" required placeholder="John Doe" class="w-full bg-slate-50 dark:bg-slate-800 border-none rounded-xl px-4 py-3 focus:ring-2 focus:ring-primary/10 transition-all outline-none text-sm">
                    </div>
                    <div>
                        <label class="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">Company / Workspace</label>
                        <div class="relative">
                            <select id="pqr-workspace-select" name="workspace_id" required class="w-full bg-slate-50 dark:bg-slate-800 border-none rounded-xl px-4 py-3 focus:ring-2 focus:ring-primary/10 transition-all outline-none text-sm appearance-none cursor-pointer">
                                <option value="" disabled selected>Loading workspaces...</option>
                            </select>
                            <span class="material-symbols-outlined absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none">expand_more</span>
                        </div>
                    </div>
                    <div>
                        <label class="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">Email</label>
                        <input type="email" name="email" required placeholder="john@example.com" class="w-full bg-slate-50 dark:bg-slate-800 border-none rounded-xl px-4 py-3 focus:ring-2 focus:ring-primary/10 transition-all outline-none text-sm">
                    </div>
                    <div>
                        <label class="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">Description</label>
                        <textarea name="description" required placeholder="Explain your issue here..." rows="3" class="w-full bg-slate-50 dark:bg-slate-800 border-none rounded-xl px-4 py-3 focus:ring-2 focus:ring-primary/10 transition-all outline-none text-sm resize-none"></textarea>
                    </div>
                    
                    <!-- File Attachment -->
                    <div>
                        <label class="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">Attachments (Optional)</label>
                        <div class="relative w-full rounded-xl border border-dashed border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors p-4 text-center cursor-pointer group">
                            <input type="file" id="pqr-file-upload" class="absolute inset-0 w-full h-full opacity-0 cursor-pointer" multiple accept="image/*,.pdf,.doc,.docx" />
                            <div class="flex flex-col items-center justify-center gap-1 pointer-events-none">
                                <span class="material-symbols-outlined text-slate-400 group-hover:text-primary dark:group-hover:text-white transition-colors">cloud_upload</span>
                                <span id="pqr-file-name" class="text-xs font-medium text-slate-500">Drag & drop or <span class="text-primary dark:text-white underline underline-offset-2">browse</span></span>
                            </div>
                        </div>
                    </div>
                    
                    <button type="submit" id="pqr-submit-btn" class="w-full bg-primary text-white font-bold py-3.5 rounded-xl hover:bg-slate-800 active:scale-[0.98] transition-all shadow-lg text-sm mt-4 disabled:opacity-50 disabled:cursor-not-allowed">
                        Send PQRS
                    </button>
                </form>
            </div>
        </div>
    `;

    document.body.insertAdjacentHTML('beforeend', modalHTML);

    const modal = document.getElementById('pqr-modal');
    const modalContent = modal.querySelector('div');
    const closeBtn = document.getElementById('close-pqr-modal');
    const openBtn = document.getElementById('pqr-floating-btn');
    const form = document.getElementById('pqr-form');
    const wsSelect = document.getElementById('pqr-workspace-select');

    // Fetch workspaces from Supabase
    const fetchWorkspaces = async () => {
        try {
            const { data, error } = await supabaseClient.from('workspaces').select('id, name').order('name');
            if (error) throw error;

            wsSelect.innerHTML = '<option value="" disabled selected>Select a company...</option>' +
                data.map(ws => `<option value="${ws.id}">${ws.name}</option>`).join('');
        } catch (err) {
            console.error('Error fetching workspaces:', err);
            wsSelect.innerHTML = '<option value="" disabled>Error loading workspaces</option>';
        }
    };

    const showModal = (e) => {
        if (e) e.preventDefault();
        fetchWorkspaces();
        modal.classList.remove('hidden');
        modal.classList.add('flex');
        setTimeout(() => {
            modal.classList.remove('opacity-0');
            modalContent.classList.remove('scale-95');
            modalContent.classList.add('scale-100');
        }, 10);
    };

    const hideModal = () => {
        modal.classList.add('opacity-0');
        modalContent.classList.remove('scale-100');
        modalContent.classList.add('scale-95');
        setTimeout(() => {
            modal.classList.add('hidden');
            modal.classList.remove('flex');
        }, 300);
    };

    if (openBtn) openBtn.onclick = showModal;
    closeBtn.onclick = hideModal;

    modal.onclick = (e) => { if (e.target === modal) hideModal(); };

    const fileInput = document.getElementById('pqr-file-upload');
    const fileNameDisplay = document.getElementById('pqr-file-name');

    if (fileInput && fileNameDisplay) {
        fileInput.addEventListener('change', (e) => {
            if (e.target.files && e.target.files.length > 0) {
                const count = e.target.files.length;
                fileNameDisplay.innerHTML = `<span class="text-emerald-500 font-bold">${count === 1 ? e.target.files[0].name : count + ' files selected'}</span>`;
            } else {
                fileNameDisplay.innerHTML = `Drag & drop or <span class="text-primary dark:text-white underline underline-offset-2">browse</span>`;
            }
        });
    }

    // Handle real submission to Supabase
    form.onsubmit = async (e) => {
        e.preventDefault();
        const btn = document.getElementById('pqr-submit-btn');
        const formData = new FormData(form);
        const files = fileInput.files;

        try {
            btn.disabled = true;
            btn.innerText = 'Sending...';

            // 1. Create the Ticket
            const { data: ticket, error: ticketError } = await supabaseClient
                .from('tickets')
                .insert([{
                    workspace_id: formData.get('workspace_id'),
                    subject: `PQRS from ${formData.get('full_name')}`,
                    description: formData.get('description'),
                    status: 'open',
                    priority: 'medium',
                    category: 'General'
                }])
                .select()
                .single();

            if (ticketError) throw ticketError;

            // 2. Upload Files & Create Attachments
            if (files.length > 0) {
                for (let i = 0; i < files.length; i++) {
                    const file = files[i];
                    const filePath = `${ticket.id}/${Date.now()}_${file.name}`;

                    const { error: uploadError } = await supabaseClient.storage
                        .from('ticket-attachments')
                        .upload(filePath, file);

                    if (uploadError) throw uploadError;

                    await supabaseClient.from('attachments').insert([{
                        ticket_id: ticket.id,
                        file_name: file.name,
                        file_path: filePath,
                        content_type: file.type
                    }]);
                }
            }

            // Success feedback — show beautiful confetti modal
            hideModal();
            form.reset();
            if (fileNameDisplay) fileNameDisplay.innerHTML = `Drag & drop or <span class="text-primary dark:text-white underline underline-offset-2">browse</span>`;
            btn.disabled = false;
            btn.innerText = 'Send PQRS';
            showTicketSuccessModal(`TKT-${ticket.id.slice(0, 6).toUpperCase()}`);


        } catch (err) {
            console.error('Submission error:', err);
            btn.innerText = 'Error! Try again';
            btn.classList.replace('bg-primary', 'bg-red-500');
            btn.disabled = false;
            setTimeout(() => {
                btn.innerText = 'Send PQRS';
                btn.classList.replace('bg-red-500', 'bg-primary');
            }, 3000);
        }
    };
}

/**
 * Universal Notification Modal
 */
function showNotificationModal(title, message, buttonText = "Understood", onConfirm = null, type = "success") {
    const modalId = 'notification-modal';
    let modal = document.getElementById(modalId);

    if (modal) modal.remove();

    const icons = {
        success: { icon: 'check_circle', color: 'bg-emerald-500/10 text-emerald-500' },
        error: { icon: 'error', color: 'bg-red-500/10 text-red-500' },
        info: { icon: 'info', color: 'bg-blue-500/10 text-blue-500' }
    };

    const currentIcon = icons[type] || icons.success;

    const modalHTML = `
        <div id="${modalId}" class="fixed inset-0 z-[2000] flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-md transition-all duration-500 opacity-0">
            <div class="bg-white/90 dark:bg-slate-900/90 w-full max-w-sm rounded-3xl shadow-2xl overflow-hidden transform scale-90 transition-all duration-500 border border-white/20 dark:border-slate-800/50 p-8 text-center">
                <div class="w-20 h-20 ${currentIcon.color} rounded-full flex items-center justify-center mx-auto mb-6">
                    <span class="material-symbols-outlined text-4xl">${currentIcon.icon}</span>
                </div>
                <h3 class="text-2xl font-black text-primary dark:text-white mb-3">${title}</h3>
                <p class="text-slate-600 dark:text-slate-400 text-sm leading-relaxed mb-8">${message}</p>
                <button id="notification-confirm-btn" class="w-full bg-primary text-white font-bold py-4 rounded-2xl hover:bg-slate-800 active:scale-[0.98] transition-all shadow-xl text-sm">
                    ${buttonText}
                </button>
            </div>
        </div>
    `;

    document.body.insertAdjacentHTML('beforeend', modalHTML);
    modal = document.getElementById(modalId);
    const content = modal.querySelector('div');
    const confirmBtn = document.getElementById('notification-confirm-btn');

    // Animations
    requestAnimationFrame(() => {
        modal.classList.add('opacity-100');
        content.classList.replace('scale-90', 'scale-100');
    });

    const closeModal = () => {
        modal.classList.replace('opacity-100', 'opacity-0');
        content.classList.replace('scale-100', 'scale-90');
        setTimeout(() => {
            modal.remove();
            if (onConfirm) onConfirm();
        }, 500);
    };

    confirmBtn.onclick = closeModal;
}

/**
 * 🎉 Ticket Success Modal with Confetti
 */
function showTicketSuccessModal(ticketId) {
    const existing = document.getElementById('ticket-success-modal');
    if (existing) existing.remove();

    // --- Confetti CSS ---
    const style = document.createElement('style');
    style.id = 'confetti-styles';
    style.textContent = `
        @keyframes confetti-fall {
            0%   { transform: translateY(-20px) rotate(0deg) scale(1); opacity: 1; }
            80%  { opacity: 1; }
            100% { transform: translateY(110vh) rotate(720deg) scale(0.5); opacity: 0; }
        }
        @keyframes confetti-sway {
            0%   { margin-left: 0; }
            25%  { margin-left: 30px; }
            75%  { margin-left: -30px; }
            100% { margin-left: 0; }
        }
        .confetti-piece {
            position: fixed;
            top: -20px;
            width: 10px;
            height: 14px;
            border-radius: 2px;
            animation: confetti-fall linear forwards, confetti-sway ease-in-out infinite;
            z-index: 9999;
            pointer-events: none;
        }
        @keyframes modal-pop {
            0%   { opacity: 0; transform: scale(0.7) translateY(30px); }
            70%  { transform: scale(1.04) translateY(-5px); }
            100% { opacity: 1; transform: scale(1) translateY(0); }
        }
        @keyframes check-bounce {
            0%   { transform: scale(0) rotate(-20deg); opacity: 0; }
            60%  { transform: scale(1.2) rotate(5deg); opacity: 1; }
            80%  { transform: scale(0.95) rotate(-3deg); }
            100% { transform: scale(1) rotate(0deg); opacity: 1; }
        }
        @keyframes id-slide {
            0%   { opacity: 0; transform: translateY(10px); }
            100% { opacity: 1; transform: translateY(0); }
        }
        .modal-pop  { animation: modal-pop 0.55s cubic-bezier(0.34,1.56,0.64,1) forwards; }
        .check-bounce { animation: check-bounce 0.6s 0.3s cubic-bezier(0.34,1.56,0.64,1) both; }
        .id-slide   { animation: id-slide 0.4s 0.55s ease-out both; }
    `;
    document.head.appendChild(style);

    // --- Confetti Pieces ---
    const colors = ['#6366f1', '#f59e0b', '#10b981', '#ef4444', '#3b82f6', '#ec4899', '#8b5cf6', '#f97316'];
    const confettiContainer = document.createElement('div');
    confettiContainer.id = 'confetti-container';
    for (let i = 0; i < 55; i++) {
        const piece = document.createElement('div');
        piece.className = 'confetti-piece';
        piece.style.left = Math.random() * 100 + 'vw';
        piece.style.backgroundColor = colors[Math.floor(Math.random() * colors.length)];
        piece.style.width = (8 + Math.random() * 8) + 'px';
        piece.style.height = (10 + Math.random() * 12) + 'px';
        piece.style.borderRadius = Math.random() > 0.5 ? '50%' : '2px';
        const dur = 2.5 + Math.random() * 3;
        const delay = Math.random() * 2;
        piece.style.animationDuration = `${dur}s, ${0.8 + Math.random()}s`;
        piece.style.animationDelay = `${delay}s, ${delay}s`;
        confettiContainer.appendChild(piece);
    }
    document.body.appendChild(confettiContainer);

    // --- Modal HTML ---
    const modal = document.createElement('div');
    modal.id = 'ticket-success-modal';
    modal.className = 'fixed inset-0 z-[3000] flex items-center justify-center p-4';
    modal.style.background = 'rgba(15,23,42,0.55)';
    modal.style.backdropFilter = 'blur(8px)';
    modal.innerHTML = `
        <div class="modal-pop bg-white dark:bg-slate-900 w-full max-w-md rounded-3xl shadow-2xl overflow-hidden border border-white/20 dark:border-slate-700 text-center py-12 px-10">
            <!-- Icon -->
            <div class="check-bounce w-24 h-24 bg-gradient-to-br from-emerald-400 to-teal-500 rounded-full flex items-center justify-center mx-auto mb-7 shadow-xl shadow-emerald-500/30">
                <span class="material-symbols-outlined text-white text-5xl" style="font-variation-settings:'FILL' 1">check_circle</span>
            </div>

            <!-- Headline -->
            <h2 class="text-3xl font-black text-slate-900 dark:text-white mb-2">Ticket Created!</h2>
            <p class="text-slate-500 dark:text-slate-400 text-sm leading-relaxed mb-6">
                Your request has been received and is in the best hands.<br>
                We'll get back to you as soon as possible.
            </p>

            <!-- Ticket ID badge -->
            <div class="id-slide inline-flex items-center gap-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl px-5 py-3 mb-8">
                <span class="material-symbols-outlined text-primary text-lg">confirmation_number</span>
                <span class="text-xs text-slate-500 font-semibold uppercase tracking-widest">Your Ticket</span>
                <span class="text-base font-black text-primary dark:text-white font-mono tracking-wider">${ticketId}</span>
            </div>

            <p class="text-xs text-slate-400 mb-8">Save this number to track your request status.</p>

            <!-- CTA -->
            <button id="success-modal-close"
                class="w-full bg-gradient-to-r from-primary to-slate-700 text-white font-bold py-4 rounded-2xl hover:scale-[1.02] active:scale-[0.98] transition-all shadow-xl shadow-primary/30 text-sm tracking-wide">
                Got it, thanks!
            </button>
        </div>
    `;
    document.body.appendChild(modal);

    // --- Close logic ---
    const closeSuccess = () => {
        modal.style.transition = 'opacity 0.35s ease, transform 0.35s ease';
        modal.style.opacity = '0';
        modal.style.transform = 'scale(0.95)';
        setTimeout(() => {
            modal.remove();
            confettiContainer.remove();
            style.remove();
        }, 350);
    };

    document.getElementById('success-modal-close').onclick = closeSuccess;
    modal.addEventListener('click', (e) => { if (e.target === modal) closeSuccess(); });
}
