document.addEventListener('DOMContentLoaded', async () => {
    // Check if we are on dashboard.html
    const grid = document.getElementById('companies-grid');
    if (!grid) return;

    // --- STATE MANAGEMENT ---
    let currentUserProfile = null;
    let currentWorkspaces = [];
    let currentTickets = [];
    let currentUsers = [];
    let activeTicket = null;
    let isGlobalAdmin = false;
    let isWorkspaceOwner = false;
    let currentWorkspace = null;

    // --- CORE DATA FETCHING ---
    const fetchData = async () => {
        try {
            // 0. Fetch Current User Profile
            if (!window.supabaseClient) {
                console.error('Supabase client not initialized');
                return;
            }
            const { data: { user } } = await window.supabaseClient.auth.getUser();
            if (!user) {
                window.location.href = '../pages/signIn.html';
                return;
            }

            const { data: profile, error: profileError } = await supabaseClient
                .from('profiles')
                .select('*')
                .eq('id', user.id)
                .single();

            if (profileError) throw profileError;
            currentUserProfile = profile;
            isGlobalAdmin = profile.is_global_admin;

            // Update UI Header
            document.querySelector('header .text-sm.font-bold').textContent = profile.full_name || 'User';
            document.querySelector('header .text-xs.text-slate-500').textContent = isGlobalAdmin ? 'Global Admin' : 'Agent';
            document.querySelector('header .w-10.h-10').textContent = (profile.full_name || 'U').substring(0, 2).toUpperCase();

            // 1. Fetch Workspaces
            // Global Admin sees all, Workspace Admin sees only theirs via RLS
            const { data: workspaces, error: wsError } = await window.supabaseClient.from('workspaces').select('*').order('name');
            if (wsError) throw wsError;
            currentWorkspaces = workspaces;

            // 2. Fetch Tickets
            // Since tickets doesn't have a FK to profiles, we just select *
            // RLS will automatically filter these for non-global admins
            const { data: tickets, error: tError } = await window.supabaseClient
                .from('tickets')
                .select('*')
                .order('created_at', { ascending: false });
            if (tError) throw tError;
            currentTickets = tickets || [];

            // 3. Fetch Workspace Members (Users) with Profile details
            // RLS will only show members of visible workspaces
            const { data: members, error: mError } = await window.supabaseClient
                .from('workspace_members')
                .select('*, profiles(*)'); // Simplified join since FK now exists
            if (mError) throw mError;
            currentUsers = members || [];

            // Compute role flags
            const myMemberships = (members || []).filter(m => m.user_id === user.id);
            isWorkspaceOwner = myMemberships.some(m => m.role === 'owner');
            const ownerMembership = myMemberships.find(m => m.role === 'owner');
            const adminMembership = myMemberships.find(m => m.role === 'admin');
            const myPrimaryMembership = ownerMembership || adminMembership;

            // Update header role label
            document.querySelector('header .text-xs.text-slate-500').textContent =
                isGlobalAdmin ? 'Global Admin' : isWorkspaceOwner ? 'Workspace Owner' : 'Agent';

            // Show/hide nav items and buttons based on role
            const isAgent = !isGlobalAdmin && !isWorkspaceOwner;
            if (isAgent) {
                // Agents only see Home + All Tickets
                document.getElementById('nav-users-agents')?.classList.add('hidden');
                document.getElementById('nav-analytics')?.classList.add('hidden');
                document.getElementById('btn-open-create-agent')?.classList.add('hidden');
            }

            // Behavior for non-global admins: Jump directly to their workspace
            if (!isGlobalAdmin && workspaces.length > 0) {
                const userWorkspace = myPrimaryMembership
                    ? workspaces.find(w => w.id === myPrimaryMembership.workspace_id)
                    : workspaces[0];
                showDetails(userWorkspace || workspaces[0]);
                // Hide parts of the sidebar that are only for global admins
                document.getElementById('view-overview').classList.add('hidden');
                document.getElementById('ws-dropdown-btn')?.parentElement?.classList.add('hidden');
            } else {
                renderOverview();
                renderWsDropdown();
            }
        } catch (err) {
            console.error('Initial fetch error:', err);
            if (err.message.includes('not found')) {
                // If profile not found, maybe redirect to landing or show error
                console.warn('Profile record missing for user');
            }
        }
    };

    // --- VIEW ELEMENTS ---
    const viewOverview = document.getElementById('view-overview');
    const viewDetails = document.getElementById('view-company-details');
    const viewAllTickets = document.getElementById('view-all-tickets');
    const viewUsers = document.getElementById('view-users');
    const viewTicketDetail = document.getElementById('view-ticket-detail');
    const btnBack = document.getElementById('btn-back-overview');
    const btnBackTickets = document.getElementById('btn-back-tickets');

    // Sidebar Links
    const navLinks = document.querySelectorAll('aside nav a');
    const wsDropdownBtn = document.getElementById('ws-dropdown-btn');
    const wsDropdownMenu = document.getElementById('ws-dropdown-menu');
    const wsDropdownIcon = document.getElementById('ws-dropdown-icon');
    const wsDropdownList = document.getElementById('ws-dropdown-list');
    const wsSearchInput = document.getElementById('ws-search-input');

    // --- WORKSPACE DROPDOWN LOGIC ---
    let isWsDropdownOpen = false;

    const renderWsDropdown = (filter = "") => {
        if (!wsDropdownList) return;
        const filtered = currentWorkspaces.filter(c => c.name.toLowerCase().includes(filter.toLowerCase()));

        if (filtered.length === 0) {
            wsDropdownList.innerHTML = `<div class="p-3 text-xs text-center text-slate-500">No workspaces found.</div>`;
            return;
        }

        wsDropdownList.innerHTML = filtered.map(c => `
            <div class="ws-dropdown-item flex items-center gap-3 px-3 py-2 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors" data-id="${c.id}">
                <div class="w-6 h-6 rounded-md bg-primary/10 text-primary flex items-center justify-center">
                    <span class="material-symbols-outlined text-[14px]">${c.icon || 'domain'}</span>
                </div>
                <div class="flex-1 min-w-0">
                    <p class="text-xs font-bold text-slate-900 dark:text-white truncate">${c.name}</p>
                </div>
            </div>
        `).join('');

        document.querySelectorAll('.ws-dropdown-item').forEach(item => {
            item.addEventListener('click', () => {
                const comp = currentWorkspaces.find(c => c.id === item.dataset.id);
                if (comp) {
                    showDetails(comp);
                    closeWsDropdown();
                    updateNavActive(null);
                    wsDropdownBtn.classList.add('bg-primary/5', 'dark:bg-primary/20', 'text-primary', 'dark:text-white');
                    wsDropdownBtn.classList.remove('text-slate-600', 'dark:text-slate-400');
                }
            });
        });
    };

    const toggleWsDropdown = () => {
        isWsDropdownOpen = !isWsDropdownOpen;
        if (isWsDropdownOpen) {
            wsDropdownMenu.classList.remove('hidden');
            wsDropdownMenu.classList.add('flex');
            wsDropdownIcon.style.transform = 'rotate(180deg)';
            renderWsDropdown();
            wsSearchInput.value = '';
            setTimeout(() => wsSearchInput.focus(), 50);
        } else {
            closeWsDropdown();
        }
    };

    const closeWsDropdown = () => {
        isWsDropdownOpen = false;
        wsDropdownMenu.classList.remove('flex');
        wsDropdownMenu.classList.add('hidden');
        wsDropdownIcon.style.transform = 'rotate(0deg)';
    };

    if (wsDropdownBtn) wsDropdownBtn.addEventListener('click', toggleWsDropdown);
    if (wsSearchInput) wsSearchInput.addEventListener('input', (e) => renderWsDropdown(e.target.value));

    // --- RENDERING VIEWS ---
    const renderOverview = () => {
        // Update Stats
        const openTickets = currentTickets.filter(t => t.status === 'open' || t.status === 'in_progress').length;
        document.querySelectorAll('#view-overview .text-2xl.font-black')[0].textContent = currentWorkspaces.length;
        document.querySelectorAll('#view-overview .text-2xl.font-black')[1].textContent = openTickets;

        grid.innerHTML = currentWorkspaces.map(c => {
            const count = currentTickets.filter(t => t.workspace_id === c.id).length;
            return `
                <div class="company-card group cursor-pointer bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-100 dark:border-slate-800 hover:border-primary dark:hover:border-slate-600 shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-300" data-id="${c.id}">
                    <div class="flex items-start justify-between mb-4">
                        <div class="w-12 h-12 rounded-xl bg-primary/5 text-primary flex items-center justify-center group-hover:scale-110 transition-transform">
                            <span class="material-symbols-outlined text-2xl">${c.icon || 'domain'}</span>
                        </div>
                        <div class="px-2.5 py-1 rounded-full bg-slate-50 dark:bg-slate-800 text-xs font-bold text-slate-500">
                            ${count} tickets
                        </div>
                    </div>
                    <h3 class="text-lg font-bold text-slate-900 dark:text-white mb-1">${c.name}</h3>
                    <p class="text-sm text-slate-500">${c.domain || ''}</p>
                </div>
            `;
        }).join('');

        document.querySelectorAll('.company-card').forEach(card => {
            card.addEventListener('click', () => {
                const comp = currentWorkspaces.find(c => c.id === card.dataset.id);
                showDetails(comp);
            });
        });
    };

    const showDetails = (company) => {
        currentWorkspace = company;
        const companyTickets = currentTickets.filter(t => t.workspace_id === company.id);

        document.getElementById('detail-company-name').textContent = company.name;
        document.getElementById('detail-company-domain').textContent = company.domain || '';
        document.getElementById('detail-company-logo').innerHTML = `<span class="material-symbols-outlined text-4xl text-primary">${company.icon || 'domain'}</span>`;
        document.getElementById('detail-total-tickets').textContent = companyTickets.length;

        const tbody = document.getElementById('tickets-table-body');
        if (companyTickets.length === 0) {
            tbody.innerHTML = `<tr><td colspan="4" class="p-8 text-center text-slate-500">No active tickets for this workspace.</td></tr>`;
        } else {
            tbody.innerHTML = companyTickets.map(t => renderTicketRow(t)).join('');
        }

        switchView(viewDetails);
        attachTicketClicks();
    };

    const renderTicketRow = (t) => {
        let sBg = 'bg-blue-500/10', sText = 'text-blue-600 dark:text-blue-400';
        if (t.status === 'open') { sBg = 'bg-amber-500/10'; sText = 'text-amber-600 dark:text-amber-400'; }
        if (t.status === 'resolved') { sBg = 'bg-emerald-500/10'; sText = 'text-emerald-600 dark:text-emerald-400'; }

        let pText = 'text-emerald-500';
        if (t.priority === 'high' || t.priority === 'urgent') pText = 'text-red-500';
        if (t.priority === 'medium') pText = 'text-amber-500';

        const date = new Date(t.created_at).toLocaleDateString();

        return `
            <tr class="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors group/row cursor-pointer border-b border-slate-100 dark:border-slate-800 last:border-0" data-ticket-id="${t.id}">
                <td class="p-4">
                    <p class="font-bold text-slate-900 dark:text-white mb-1 group-hover/row:text-primary transition-colors">${t.subject}</p>
                    <p class="text-[10px] text-slate-400 font-mono">${t.id.slice(0, 8)}</p>
                </td>
                <td class="p-4">
                    <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full ${sBg} ${sText} text-xs font-bold capitalize">
                        <span class="w-1.5 h-1.5 rounded-full bg-current"></span>
                        ${t.status.replace('_', ' ')}
                    </span>
                </td>
                <td class="p-4">
                    <span class="text-xs font-bold capitalize ${pText}">${t.priority}</span>
                </td>
                <td class="p-4 text-sm text-slate-500">${date}</td>
            </tr>
        `;
    };

    const showTicketDetail = async (ticketId) => {
        const ticket = currentTickets.find(t => t.id === ticketId);
        if (!ticket) return;
        activeTicket = ticket;

        // Ticket ID (breadcrumb + sidebar)
        const shortId = `TKT-${ticket.id.slice(0, 6).toUpperCase()}`;
        document.getElementById('ticket-detail-id').textContent = shortId;
        const sidebarId = document.getElementById('ticket-detail-id-sidebar');
        if (sidebarId) sidebarId.textContent = shortId;

        // Subject, Category, Description
        document.getElementById('ticket-detail-subject').textContent = ticket.subject;
        document.getElementById('ticket-detail-tag').textContent = ticket.category || 'General';
        document.getElementById('ticket-detail-description').textContent = ticket.description;
        const catSidebar = document.getElementById('ticket-detail-category-sidebar');
        if (catSidebar) catSidebar.textContent = ticket.category || 'General';

        // Requester & Date
        const requesterEl = document.getElementById('ticket-detail-requester');
        if (requesterEl) requesterEl.textContent = ticket.full_name || ticket.email || 'Customer';
        const avatarEl = document.getElementById('ticket-detail-avatar');
        if (avatarEl) avatarEl.textContent = (ticket.full_name || ticket.email || 'C').charAt(0).toUpperCase();

        const dateStr = new Date(ticket.created_at).toLocaleString();
        const createdEl = document.getElementById('ticket-detail-created');
        if (createdEl) createdEl.textContent = dateStr;
        const createdSidebar = document.getElementById('ticket-detail-created-sidebar');
        if (createdSidebar) createdSidebar.textContent = dateStr;

        // Status badge in header
        const statusBadge = document.getElementById('ticket-detail-status-badge');
        if (statusBadge) {
            const statusMap = {
                open: { bg: 'bg-amber-500/10 text-amber-600', dot: 'bg-amber-500', label: 'Open' },
                in_progress: { bg: 'bg-blue-500/10 text-blue-600', dot: 'bg-blue-500', label: 'In Progress' },
                resolved: { bg: 'bg-emerald-500/10 text-emerald-600', dot: 'bg-emerald-500', label: 'Resolved' },
                closed: { bg: 'bg-slate-500/10 text-slate-500', dot: 'bg-slate-400', label: 'Closed' }
            };
            const s = statusMap[ticket.status] || statusMap.open;
            statusBadge.className = `ticket-status-badge px-2.5 py-1 ${s.bg} rounded-lg text-[10px] font-black uppercase tracking-widest flex items-center gap-1`;
            statusBadge.innerHTML = `<span class="w-1.5 h-1.5 rounded-full ${s.dot} inline-block"></span>${s.label}`;
        }

        // Reset pending changes when opening a new ticket
        pendingStatus = null;
        pendingPriority = null;

        // Status & priority selects + pill init
        document.getElementById('ticket-status-select').value = ticket.status;
        document.getElementById('ticket-priority-select').value = ticket.priority;
        setTimeout(() => initActivePills(ticket.status, ticket.priority), 50);

        // Set response composer avatar from current user profile
        const composerAvatar = document.getElementById('response-composer-avatar');
        if (composerAvatar && currentUserProfile) {
            composerAvatar.textContent = (currentUserProfile.full_name || 'A').substring(0, 2).toUpperCase();
        }

        // Fetch History (Comments)
        const { data: comments } = await window.supabaseClient
            .from('comments')
            .select('*, profiles(full_name)')
            .eq('ticket_id', ticketId)
            .order('created_at', { ascending: true });

        const historyContainer = document.getElementById('ticket-detail-history');
        if (comments && comments.length > 0) {
            historyContainer.innerHTML = comments.map(c => {
                const isStaff = !!c.author_id;
                const name = c.profiles?.full_name || 'Agent';
                const initial = name.charAt(0).toUpperCase();
                const timeStr = new Date(c.created_at).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
                return `
                    <div class="flex gap-3 ${isStaff ? 'flex-row-reverse' : ''}">
                        <div class="w-9 h-9 rounded-full flex-shrink-0 flex items-center justify-center font-bold text-sm shadow
                            ${isStaff ? 'bg-gradient-to-tr from-primary to-slate-600 text-white' : 'bg-gradient-to-tr from-blue-400 to-indigo-500 text-white'}">
                            ${initial}
                        </div>
                        <div class="flex-1 ${isStaff ? 'items-end' : 'items-start'} flex flex-col gap-1 max-w-[80%]">
                            <div class="flex items-center gap-2 ${isStaff ? 'flex-row-reverse' : ''}">
                                <p class="text-xs font-black text-slate-900 dark:text-white">${name}</p>
                                <span class="text-[10px] text-slate-400">${timeStr}</span>
                                ${isStaff ? '<span class="px-1.5 py-0.5 bg-primary/10 text-primary text-[9px] font-black uppercase rounded-full">Agent</span>' : ''}
                            </div>
                            <div class="px-4 py-3 rounded-2xl text-sm leading-relaxed ${isStaff
                        ? 'bg-primary text-white rounded-tr-none shadow-lg shadow-primary/20'
                        : 'bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 text-slate-700 dark:text-slate-300 rounded-tl-none shadow-sm'}">
                                ${c.content}
                            </div>
                        </div>
                    </div>
                `;
            }).join('');
        } else {
            historyContainer.innerHTML = `
                <div class="flex flex-col items-center justify-center py-10 text-center">
                    <span class="material-symbols-outlined text-4xl text-slate-300 dark:text-slate-600 mb-3">chat_bubble_outline</span>
                    <p class="text-sm font-semibold text-slate-400">No responses yet</p>
                    <p class="text-xs text-slate-400 mt-1">Be the first to reply below!</p>
                </div>`;
        }

        // Fetch Attachments
        const { data: attachments } = await window.supabaseClient
            .from('attachments')
            .select('*')
            .eq('ticket_id', ticketId);

        const attachContainer = document.getElementById('ticket-detail-attachments');
        if (attachments && attachments.length > 0) {
            document.getElementById('ticket-detail-attachments-section').classList.remove('hidden');
            attachContainer.innerHTML = attachments.map(a => `
                <div class="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 p-3 rounded-xl flex items-center gap-3 cursor-pointer hover:border-primary transition-all group shadow-sm" onclick="window.open('${window.supabaseClient.storage.from('ticket-attachments').getPublicUrl(a.file_path).data.publicUrl}', '_blank')">
                    <div class="w-10 h-10 rounded-lg bg-slate-50 dark:bg-slate-800 flex items-center justify-center text-slate-400 group-hover:text-primary transition-colors">
                        <span class="material-symbols-outlined">${a.content_type?.startsWith('image/') ? 'image' : 'description'}</span>
                    </div>
                    <div class="min-w-0">
                        <p class="text-[11px] font-bold text-slate-900 dark:text-white truncate">${a.file_name}</p>
                        <p class="text-[10px] text-slate-500 uppercase font-black tracking-tighter">${a.content_type?.split('/')[1] || 'file'}</p>
                    </div>
                </div>
            `).join('');
        } else {
            document.getElementById('ticket-detail-attachments-section').classList.add('hidden');
        }

        switchView(viewTicketDetail);
    };


    // --- NAVIGATION LOGIC ---
    const switchView = (targetView) => {
        const views = [viewOverview, viewDetails, viewAllTickets, viewUsers, viewTicketDetail];
        views.forEach(v => {
            if (v && !v.classList.contains('hidden')) {
                v.style.opacity = '0';
                v.style.transform = 'translateY(10px)';
                setTimeout(() => {
                    v.classList.add('hidden');
                    if (targetView) {
                        targetView.classList.remove('hidden');
                        requestAnimationFrame(() => {
                            targetView.style.opacity = '1';
                            targetView.style.transform = 'translateY(0)';
                        });
                    }
                }, 300);
            }
        });
    };

    const attachTicketClicks = () => {
        document.querySelectorAll('[data-ticket-id]').forEach(el => {
            el.addEventListener('click', () => showTicketDetail(el.dataset.ticketId));
        });
    };

    const updateNavActive = (activeLink) => {
        navLinks.forEach(l => l.classList.remove('bg-primary/5', 'dark:bg-primary/20', 'text-primary', 'dark:text-white'));
        if (activeLink) activeLink.classList.add('bg-primary/5', 'dark:bg-primary/20', 'text-primary', 'dark:text-white');
    };

    // --- HOME BUTTON ---
    const navHome = document.getElementById('nav-home');
    if (navHome) {
        navHome.addEventListener('click', (e) => {
            e.preventDefault();
            updateNavActive(null);
            navHome.classList.add('bg-primary/5', 'dark:bg-primary/20', 'text-primary', 'dark:text-white');
            if (isGlobalAdmin) {
                renderOverview();
                switchView(viewOverview);
            } else {
                if (currentWorkspace) {
                    showDetails(currentWorkspace);
                    switchView(viewDetails);
                }
            }
        });
    }

    // --- SIDEBAR CLICKS ---
    document.getElementById('nav-all-tickets')?.addEventListener('click', (e) => {
        e.preventDefault();
        atFilter = 'all';
        atSearch = '';
        renderAllTickets();
        switchView(viewAllTickets);
        updateNavActive(document.getElementById('nav-all-tickets'));
    });

    document.getElementById('nav-users-agents')?.addEventListener('click', (e) => {
        e.preventDefault();
        renderAllUsers();
        switchView(viewUsers);
        updateNavActive(document.getElementById('nav-users-agents'));
    });

    document.getElementById('nav-analytics')?.addEventListener('click', (e) => {
        e.preventDefault();
        alert('Analytics coming soon!');
    });

    // --- ALL TICKETS STATE ---
    let atFilter = 'all';
    let atSearch = '';

    const renderAllTickets = () => {
        // Update stats
        document.getElementById('at-stat-open').textContent = currentTickets.filter(t => t.status === 'open').length;
        document.getElementById('at-stat-inprogress').textContent = currentTickets.filter(t => t.status === 'in_progress').length;
        document.getElementById('at-stat-closed').textContent = currentTickets.filter(t => t.status === 'closed' || t.status === 'resolved').length;
        document.getElementById('at-stat-urgent').textContent = currentTickets.filter(t => t.priority === 'urgent').length;

        applyAllTicketsFilter();
        setupAllTicketsControls();
    };

    const applyAllTicketsFilter = () => {
        let filtered = currentTickets;

        if (atFilter === 'urgent') {
            filtered = filtered.filter(t => t.priority === 'urgent');
        } else if (atFilter !== 'all') {
            filtered = filtered.filter(t => t.status === atFilter);
        }

        if (atSearch.trim()) {
            const q = atSearch.trim().toLowerCase();
            filtered = filtered.filter(t =>
                (t.subject || '').toLowerCase().includes(q) ||
                (t.full_name || '').toLowerCase().includes(q) ||
                (t.email || '').toLowerCase().includes(q)
            );
        }

        const tbody = document.getElementById('all-tickets-table-body');
        const emptyState = document.getElementById('at-empty-state');
        const countLabel = document.getElementById('at-count-label');

        countLabel.textContent = `Showing ${filtered.length} ticket${filtered.length !== 1 ? 's' : ''}`;

        if (filtered.length === 0) {
            tbody.innerHTML = '';
            emptyState.classList.remove('hidden');
            emptyState.classList.add('flex');
        } else {
            emptyState.classList.add('hidden');
            emptyState.classList.remove('flex');
            tbody.innerHTML = filtered.map(t => {
                const ws = currentWorkspaces.find(w => w.id === t.workspace_id);
                const statusMap = {
                    open: { bg: 'bg-amber-500/10', text: 'text-amber-600 dark:text-amber-400', dot: 'bg-amber-500', label: 'Open' },
                    in_progress: { bg: 'bg-blue-500/10', text: 'text-blue-600 dark:text-blue-400', dot: 'bg-blue-500', label: 'In Progress' },
                    resolved: { bg: 'bg-emerald-500/10', text: 'text-emerald-600 dark:text-emerald-400', dot: 'bg-emerald-500', label: 'Resolved' },
                    closed: { bg: 'bg-slate-400/10', text: 'text-slate-500 dark:text-slate-400', dot: 'bg-slate-400', label: 'Closed' },
                };
                const priorityMap = {
                    low: 'text-teal-500',
                    medium: 'text-yellow-500',
                    high: 'text-orange-500',
                    urgent: 'text-red-500',
                };
                const s = statusMap[t.status] || statusMap.open;
                const pColor = priorityMap[t.priority] || 'text-slate-500';
                const initial = (t.full_name || t.email || 'C').charAt(0).toUpperCase();
                const date = new Date(t.created_at).toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' });

                return `
                    <tr class="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors group/row cursor-pointer" data-ticket-id="${t.id}">
                        <td class="px-5 py-4 max-w-xs">
                            <p class="font-bold text-slate-900 dark:text-white text-sm mb-0.5 group-hover/row:text-primary transition-colors truncate">${t.subject}</p>
                            <p class="text-[10px] text-slate-400 font-mono">#${t.id.slice(0, 8).toUpperCase()}</p>
                        </td>
                        <td class="px-5 py-4">
                            <div class="flex items-center gap-2">
                                <div class="w-7 h-7 rounded-full bg-gradient-to-tr from-slate-300 to-slate-400 dark:from-slate-600 dark:to-slate-700 flex items-center justify-center text-xs font-bold text-white flex-shrink-0">${initial}</div>
                                <div class="min-w-0">
                                    <p class="text-xs font-bold text-slate-700 dark:text-slate-200 truncate">${t.full_name || 'Customer'}</p>
                                    <p class="text-[10px] text-slate-400 truncate">${t.email || ''}</p>
                                </div>
                            </div>
                        </td>
                        <td class="px-5 py-4 hidden md:table-cell">
                            <div class="flex items-center gap-1.5">
                                <span class="material-symbols-outlined text-[14px] text-primary">${ws?.icon || 'domain'}</span>
                                <span class="text-xs font-semibold text-slate-600 dark:text-slate-300">${ws?.name || '—'}</span>
                            </div>
                        </td>
                        <td class="px-5 py-4">
                            <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full ${s.bg} ${s.text} text-[10px] font-black uppercase tracking-wide whitespace-nowrap">
                                <span class="w-1.5 h-1.5 rounded-full ${s.dot} flex-shrink-0"></span>${s.label}
                            </span>
                        </td>
                        <td class="px-5 py-4 hidden sm:table-cell">
                            <span class="text-xs font-black capitalize ${pColor}">${t.priority}</span>
                        </td>
                        <td class="px-5 py-4 hidden lg:table-cell">
                            <span class="text-xs font-semibold text-slate-500 px-2 py-0.5 bg-slate-100 dark:bg-slate-800 rounded-lg">${t.category || 'General'}</span>
                        </td>
                        <td class="px-5 py-4 hidden lg:table-cell text-xs text-slate-400 font-semibold whitespace-nowrap">${date}</td>
                    </tr>
                `;
            }).join('');
        }
        attachTicketClicks();
    };

    const setupAllTicketsControls = () => {
        // Filter buttons
        document.querySelectorAll('.at-filter-btn').forEach(btn => {
            btn.onclick = () => {
                atFilter = btn.dataset.filter;
                document.querySelectorAll('.at-filter-btn').forEach(b => {
                    b.classList.remove('bg-primary', 'text-white');
                    b.classList.add('bg-slate-100', 'dark:bg-slate-800', 'text-slate-600', 'dark:text-slate-300');
                });
                btn.classList.add('bg-primary', 'text-white');
                btn.classList.remove('bg-slate-100', 'dark:bg-slate-800', 'text-slate-600', 'dark:text-slate-300');
                applyAllTicketsFilter();
            };
        });

        // Search input
        const searchInput = document.getElementById('at-search');
        if (searchInput) {
            searchInput.oninput = (e) => {
                atSearch = e.target.value;
                applyAllTicketsFilter();
            };
        }
    };

    const renderAllUsers = () => {
        const grid = document.getElementById('all-users-grid');
        const roleColors = {
            owner: 'bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400',
            admin: 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400',
        };
        const gradients = [
            'from-violet-400 to-indigo-500',
            'from-rose-400 to-pink-500',
            'from-emerald-400 to-teal-500',
            'from-amber-400 to-orange-500',
            'from-sky-400 to-blue-500',
            'from-fuchsia-400 to-purple-500',
        ];
        grid.innerHTML = currentUsers.map((m, i) => {
            const ws = currentWorkspaces.find(w => w.id === m.workspace_id);
            const name = m.profiles?.full_name || 'User';
            const initial = name.charAt(0).toUpperCase();
            const grad = gradients[i % gradients.length];
            const roleLabel = m.role === 'owner' ? 'Owner' : 'Agent';
            const roleClass = roleColors[m.role] || roleColors.admin;
            return `
            <div class="bg-white dark:bg-slate-900 rounded-2xl border border-slate-100 dark:border-slate-800 p-6 shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-300 text-center group">
                <div class="relative w-16 h-16 mx-auto mb-4">
                    <div class="w-16 h-16 rounded-full bg-gradient-to-tr ${grad} flex items-center justify-center text-2xl font-black text-white shadow-lg">
                        ${initial}
                    </div>
                    <div class="absolute -bottom-1 -right-1 w-5 h-5 rounded-full ${m.role === 'owner' ? 'bg-amber-500' : 'bg-blue-500'} border-2 border-white dark:border-slate-900 flex items-center justify-center">
                        <span class="material-symbols-outlined text-white" style="font-size:11px">${m.role === 'owner' ? 'star' : 'support_agent'}</span>
                    </div>
                </div>
                <h3 class="font-black text-base text-slate-900 dark:text-white mb-1">${name}</h3>
                <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider ${roleClass}">${roleLabel}</span>
                ${isGlobalAdmin && ws ? `
                    <div class="mt-3 flex items-center justify-center gap-1.5">
                        <span class="material-symbols-outlined text-[13px] text-primary">${ws.icon || 'domain'}</span>
                        <span class="text-[11px] text-slate-400 font-bold">${ws.name}</span>
                    </div>` : ''}
            </div>`;
        }).join('');
    };

    // --- CREATE AGENT MODAL ---
    const modalCreateAgent = document.getElementById('modal-create-agent');
    const createAgentForm = document.getElementById('create-agent-form');
    const createAgentMsg = document.getElementById('create-agent-msg');

    const openCreateAgentModal = () => {
        if (!currentWorkspace) {
            showToast('Please open a workspace first', 'error');
            return;
        }
        document.getElementById('modal-agent-workspace-label').textContent = `Workspace: ${currentWorkspace.name}`;
        document.getElementById('agent-fullname').value = '';
        document.getElementById('agent-email').value = '';
        document.getElementById('agent-password').value = '';
        createAgentMsg.className = 'hidden text-sm font-semibold rounded-xl px-4 py-3';
        createAgentMsg.textContent = '';
        modalCreateAgent.classList.remove('hidden');
        modalCreateAgent.classList.add('flex');
        setTimeout(() => document.getElementById('agent-fullname').focus(), 50);
    };

    const closeCreateAgentModal = () => {
        modalCreateAgent.classList.add('hidden');
        modalCreateAgent.classList.remove('flex');
    };

    document.getElementById('btn-open-create-agent')?.addEventListener('click', openCreateAgentModal);
    document.getElementById('btn-close-agent-modal')?.addEventListener('click', closeCreateAgentModal);
    document.getElementById('btn-cancel-create-agent')?.addEventListener('click', closeCreateAgentModal);
    modalCreateAgent?.addEventListener('click', (e) => { if (e.target === modalCreateAgent) closeCreateAgentModal(); });

    // Toggle password visibility
    document.getElementById('toggle-agent-password')?.addEventListener('click', () => {
        const input = document.getElementById('agent-password');
        const icon = document.querySelector('#toggle-agent-password .material-symbols-outlined');
        if (input.type === 'password') {
            input.type = 'text';
            icon.textContent = 'visibility_off';
        } else {
            input.type = 'password';
            icon.textContent = 'visibility';
        }
    });

    const showAgentMsg = (text, isError = false) => {
        createAgentMsg.className = `text-sm font-semibold rounded-xl px-4 py-3 ${isError ? 'bg-red-50 text-red-600 dark:bg-red-900/30 dark:text-red-400' : 'bg-emerald-50 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-400'}`;
        createAgentMsg.textContent = text;
        createAgentMsg.classList.remove('hidden');
    };

    createAgentForm?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const name = document.getElementById('agent-fullname').value.trim();
        const email = document.getElementById('agent-email').value.trim();
        const password = document.getElementById('agent-password').value;
        const submitBtn = document.getElementById('btn-submit-create-agent');

        if (!currentWorkspace) { showAgentMsg('No workspace selected.', true); return; }

        submitBtn.disabled = true;
        submitBtn.innerHTML = '<span class="material-symbols-outlined text-lg animate-spin">refresh</span> Creating...';
        createAgentMsg.classList.add('hidden');

        try {
            // 1. Create auth user via admin API
            const createResp = await fetch(`${window.SUPABASE_URL}/auth/v1/admin/users`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'apikey': window.SUPABASE_SERVICE_KEY,
                    'Authorization': `Bearer ${window.SUPABASE_SERVICE_KEY}`
                },
                body: JSON.stringify({
                    email,
                    password,
                    email_confirm: true,
                    user_metadata: { full_name: name, company: '' }
                })
            });
            const createData = await createResp.json();
            if (!createResp.ok) throw new Error(createData.msg || createData.message || 'Error creating user');

            const newUserId = createData.id;

            // 2. Wait briefly for trigger to fire, then delete auto-created workspace
            await new Promise(r => setTimeout(r, 1200));

            const membResp = await fetch(
                `${window.SUPABASE_URL}/rest/v1/workspace_members?user_id=eq.${newUserId}&role=eq.owner&select=workspace_id`,
                { headers: { 'apikey': window.SUPABASE_SERVICE_KEY, 'Authorization': `Bearer ${window.SUPABASE_SERVICE_KEY}` } }
            );
            const agentMembers = await membResp.json();

            if (Array.isArray(agentMembers) && agentMembers.length > 0) {
                await fetch(
                    `${window.SUPABASE_URL}/rest/v1/workspaces?id=eq.${agentMembers[0].workspace_id}`,
                    { method: 'DELETE', headers: { 'apikey': window.SUPABASE_SERVICE_KEY, 'Authorization': `Bearer ${window.SUPABASE_SERVICE_KEY}` } }
                );
            }

            // 3. Add agent to current workspace as admin
            await fetch(`${window.SUPABASE_URL}/rest/v1/workspace_members`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'apikey': window.SUPABASE_SERVICE_KEY,
                    'Authorization': `Bearer ${window.SUPABASE_SERVICE_KEY}`
                },
                body: JSON.stringify({ workspace_id: currentWorkspace.id, user_id: newUserId, role: 'admin' })
            });

            // 4. Refresh users list
            const { data: freshMembers } = await window.supabaseClient.from('workspace_members').select('*, profiles(*)');
            if (freshMembers) currentUsers = freshMembers;

            showAgentMsg(`Agent "${name}" created successfully!`);
            renderAllUsers();

            setTimeout(() => {
                closeCreateAgentModal();
                showToast(`Agent ${name} added to ${currentWorkspace.name}`);
            }, 1500);

        } catch (err) {
            showAgentMsg(err.message || 'Unexpected error. Try again.', true);
        } finally {
            submitBtn.disabled = false;
            submitBtn.innerHTML = '<span class="material-symbols-outlined text-lg">person_add</span> Create Agent';
        }
    });

    // --- PILL BUTTON HELPERS ---
    const statusConfig = {
        open: { border: 'border-amber-400', bg: 'bg-amber-50 dark:bg-amber-900/30', icon: 'text-amber-500' },
        in_progress: { border: 'border-blue-400', bg: 'bg-blue-50 dark:bg-blue-900/30', icon: 'text-blue-500' },
        resolved: { border: 'border-emerald-400', bg: 'bg-emerald-50 dark:bg-emerald-900/30', icon: 'text-emerald-500' },
        closed: { border: 'border-slate-400', bg: 'bg-slate-100 dark:bg-slate-700', icon: 'text-slate-500' }
    };

    const priorityConfig = {
        low: { border: 'border-teal-400', bg: 'bg-teal-50 dark:bg-teal-900/30', icon: 'text-teal-500' },
        medium: { border: 'border-yellow-400', bg: 'bg-yellow-50 dark:bg-yellow-900/30', icon: 'text-yellow-500' },
        high: { border: 'border-orange-400', bg: 'bg-orange-50 dark:bg-orange-900/30', icon: 'text-orange-500' },
        urgent: { border: 'border-red-400', bg: 'bg-red-50 dark:bg-red-900/30', icon: 'text-red-500' }
    };

    const initActivePills = (status, priority) => {
        document.querySelectorAll('#status-pill-group button').forEach(btn => {
            const isActive = btn.dataset.status === status;
            const cfg = statusConfig[btn.dataset.status];
            if (!cfg) return;
            btn.classList.remove('border-transparent', 'border-amber-400', 'border-blue-400', 'border-emerald-400', 'border-slate-400',
                'bg-amber-50', 'bg-blue-50', 'bg-emerald-50', 'bg-slate-100', 'dark:bg-amber-900/30', 'dark:bg-blue-900/30', 'dark:bg-emerald-900/30', 'dark:bg-slate-700', 'shadow-sm');
            btn.classList.add('border-transparent', 'bg-slate-50', 'dark:bg-slate-800');
            if (isActive) {
                btn.classList.remove('border-transparent', 'bg-slate-50', 'dark:bg-slate-800');
                btn.classList.add(cfg.border, ...cfg.bg.split(' '), 'shadow-sm');
            }
        });
        document.querySelectorAll('#priority-pill-group button').forEach(btn => {
            const isActive = btn.dataset.priority === priority;
            const cfg = priorityConfig[btn.dataset.priority];
            if (!cfg) return;
            btn.classList.remove('border-transparent', 'border-teal-400', 'border-yellow-400', 'border-orange-400', 'border-red-400',
                'bg-teal-50', 'bg-yellow-50', 'bg-orange-50', 'bg-red-50', 'dark:bg-teal-900/30', 'dark:bg-yellow-900/30', 'dark:bg-orange-900/30', 'dark:bg-red-900/30', 'shadow-sm');
            btn.classList.add('border-transparent', 'bg-slate-50', 'dark:bg-slate-800');
            if (isActive) {
                btn.classList.remove('border-transparent', 'bg-slate-50', 'dark:bg-slate-800');
                btn.classList.add(cfg.border, ...cfg.bg.split(' '), 'shadow-sm');
            }
        });
    };

    // --- TOAST NOTIFICATION ---
    const showToast = (message, type = 'success') => {
        const existing = document.getElementById('dashboard-toast');
        if (existing) existing.remove();

        const toast = document.createElement('div');
        toast.id = 'dashboard-toast';
        const isSuccess = type === 'success';
        toast.className = `fixed bottom-6 right-6 z-[9999] flex items-center gap-3 px-4 py-3 rounded-2xl shadow-xl text-sm font-bold transition-all duration-300 opacity-0 translate-y-2
            ${isSuccess ? 'bg-emerald-500 text-white' : 'bg-red-500 text-white'}`;
        toast.innerHTML = `<span class="material-symbols-outlined text-lg">${isSuccess ? 'check_circle' : 'error'}</span>${message}`;
        document.body.appendChild(toast);

        requestAnimationFrame(() => {
            toast.classList.remove('opacity-0', 'translate-y-2');
            toast.classList.add('opacity-100', 'translate-y-0');
        });
        setTimeout(() => {
            toast.classList.add('opacity-0', 'translate-y-2');
            setTimeout(() => toast.remove(), 300);
        }, 2500);
    };

    // pending changes tracking
    let pendingStatus = null;
    let pendingPriority = null;

    // --- STATUS PILL CLICKS (visual only) ---
    document.querySelectorAll('#status-pill-group button').forEach(btn => {
        btn.addEventListener('click', () => {
            if (!activeTicket) return;
            pendingStatus = btn.dataset.status;
            document.getElementById('ticket-status-select').value = pendingStatus;
            initActivePills(pendingStatus, pendingPriority || activeTicket.priority);
        });
    });

    // --- PRIORITY PILL CLICKS (visual only) ---
    document.querySelectorAll('#priority-pill-group button').forEach(btn => {
        btn.addEventListener('click', () => {
            if (!activeTicket) return;
            pendingPriority = btn.dataset.priority;
            document.getElementById('ticket-priority-select').value = pendingPriority;
            initActivePills(pendingStatus || activeTicket.status, pendingPriority);
        });
    });

    // --- SAVE PROPERTIES BUTTON ---
    const btnSaveProperties = document.getElementById('btn-save-properties');
    if (btnSaveProperties) {
        btnSaveProperties.addEventListener('click', async () => {
            if (!activeTicket) return;
            const newStatus = pendingStatus || activeTicket.status;
            const newPriority = pendingPriority || activeTicket.priority;

            btnSaveProperties.disabled = true;
            btnSaveProperties.innerHTML = '<span class="material-symbols-outlined text-lg animate-spin">refresh</span> Saving...';

            const { error } = await window.supabaseClient
                .from('tickets')
                .update({ status: newStatus, priority: newPriority })
                .eq('id', activeTicket.id);

            btnSaveProperties.disabled = false;
            btnSaveProperties.innerHTML = '<span class="material-symbols-outlined text-lg">save</span> Save Changes';

            if (error) { showToast('Error saving changes', 'error'); return; }

            activeTicket.status = newStatus;
            activeTicket.priority = newPriority;
            pendingStatus = null;
            pendingPriority = null;

            const statusBadge = document.getElementById('ticket-detail-status-badge');
            if (statusBadge) {
                const statusMap = {
                    open: { bg: 'bg-amber-500/10 text-amber-600', dot: 'bg-amber-500', label: 'Open' },
                    in_progress: { bg: 'bg-blue-500/10 text-blue-600', dot: 'bg-blue-500', label: 'In Progress' },
                    resolved: { bg: 'bg-emerald-500/10 text-emerald-600', dot: 'bg-emerald-500', label: 'Resolved' },
                    closed: { bg: 'bg-slate-500/10 text-slate-500', dot: 'bg-slate-400', label: 'Closed' }
                };
                const s = statusMap[newStatus] || statusMap.open;
                statusBadge.className = `ticket-status-badge px-2.5 py-1 ${s.bg} rounded-lg text-[10px] font-black uppercase tracking-widest flex items-center gap-1`;
                statusBadge.innerHTML = `<span class="w-1.5 h-1.5 rounded-full ${s.dot} inline-block"></span>${s.label}`;
            }

            showToast('Changes saved successfully');
        });
    }


    document.getElementById('btn-send-response').addEventListener('click', async () => {
        const input = document.getElementById('ticket-response-input');
        const msg = input.value.trim();
        if (!msg || !activeTicket) return;

        try {
            const { data: { user } } = await supabaseClient.auth.getUser();
            const { error } = await supabaseClient.from('comments').insert([{
                ticket_id: activeTicket.id,
                author_id: user.id,
                content: msg,
                is_internal: false
            }]);

            if (error) throw error;
            input.value = '';
            showTicketDetail(activeTicket.id); // Refresh history
        } catch (err) {
            alert('Error sending message: ' + err.message);
        }
    });

    // Back buttons
    if (btnBack) btnBack.addEventListener('click', () => switchView(viewOverview));
    if (btnBackTickets) btnBackTickets.addEventListener('click', () => {
        if (viewDetails.classList.contains('hidden')) switchView(viewOverview);
        else switchView(viewDetails);
    });

    // Close Ticket button
    const btnCloseTicket = document.getElementById('btn-close-ticket');
    if (btnCloseTicket) {
        btnCloseTicket.addEventListener('click', async () => {
            if (!activeTicket) return;
            if (activeTicket.status === 'closed') {
                alert('This ticket is already closed.');
                return;
            }
            if (!confirm('Are you sure you want to close this ticket? This action marks it as resolved and closed.')) return;

            const { error } = await window.supabaseClient
                .from('tickets')
                .update({ status: 'closed' })
                .eq('id', activeTicket.id);

            if (error) { showToast('Error closing ticket', 'error'); return; }

            activeTicket.status = 'closed';
            initActivePills('closed', activeTicket.priority);

            const statusBadge = document.getElementById('ticket-detail-status-badge');
            if (statusBadge) {
                statusBadge.className = 'ticket-status-badge px-2.5 py-1 bg-slate-500/10 text-slate-500 rounded-lg text-[10px] font-black uppercase tracking-widest flex items-center gap-1';
                statusBadge.innerHTML = '<span class="w-1.5 h-1.5 rounded-full bg-slate-400 inline-block"></span>Closed';
            }

            showToast('Ticket closed successfully');
            btnCloseTicket.disabled = true;
            btnCloseTicket.classList.replace('text-red-500', 'text-slate-400');
            btnCloseTicket.classList.replace('border-red-200', 'border-slate-200');
            btnCloseTicket.innerHTML = '<span class="material-symbols-outlined text-lg">lock</span> Ticket Closed';
        });
    }

    // Init expansion animations from main.js (global)
    [viewOverview, viewDetails, viewAllTickets, viewUsers, viewTicketDetail].forEach(view => {
        if (view) {
            view.style.transition = 'all 300ms ease-in-out';
            if (view !== viewOverview) {
                view.style.opacity = '0';
                view.style.transform = 'translateY(10px)';
            }
        }
    });

    // START
    await fetchData();
});

