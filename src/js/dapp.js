// ============================================================
// 完整功能版 - 不依赖任何外部库
// ============================================================

// ============ ABI 编码工具 ============

function abiEncodeString(str) {
    const bytes = new TextEncoder().encode(str);
    const hex = Array.from(bytes).map(b => b.toString(16).padStart(2, '0')).join('');
    return hex;
}

function abiEncodeUint256(val) {
    return BigInt(val).toString(16).padStart(64, '0');
}

function abiEncodeAddress(addr) {
    return addr.slice(2).padStart(64, '0');
}

// 编码 createProject 调用
function encodeCreateProject(name, description, target, days) {
    let data = '0x929e81d9';
    const nameBytes = abiEncodeString(name);
    const nameLen = new TextEncoder().encode(name).length;
    const descBytes = abiEncodeString(description);
    const descLen = new TextEncoder().encode(description).length;

    const nameOffset = '0000000000000000000000000000000000000000000000000000000000000040';
    const descOffset = '0000000000000000000000000000000000000000000000000000000000000080';
    const targetHex = abiEncodeUint256(target);
    const daysHex = abiEncodeUint256(days);

    const nameLenHex = abiEncodeUint256(nameLen);
    const nameData = nameLenHex + nameBytes;
    const descLenHex = abiEncodeUint256(descLen);
    const descData = descLenHex + descBytes;

    data += nameOffset + descOffset + targetHex + daysHex + nameData + descData;
    return data;
}

// 编码 donate 调用
function encodeDonate(projectId) {
    return '0x7bde82f2' + abiEncodeUint256(projectId);
}

// 编码 endProject 调用
function encodeEndProject(projectId) {
    return '0x53db53d2' + abiEncodeUint256(projectId);
}

// 编码 refund 调用
function encodeRefund(projectId) {
    return '0xfb86a404' + abiEncodeUint256(projectId);
}

// 编码 withdraw 调用
function encodeWithdraw(projectId) {
    return '0x2e1a7d4d' + abiEncodeUint256(projectId);
}

// ============ 发送交易 ============

async function sendTransaction(to, data, value) {
    if (!to || !to.startsWith('0x')) {
        throw new Error('无效的合约地址: ' + to);
    }
    const txParams = {
        to: to,
        data: data,
        value: value ? '0x' + BigInt(value).toString(16) : '0x0'
    };
    try {
        const gas = await window.ethereum.request({
            method: 'eth_estimateGas',
            params: [txParams]
        });
        txParams.gas = gas;
    } catch (e) {
        txParams.gas = '0x100000';
    }
    const txHash = await window.ethereum.request({
        method: 'eth_sendTransaction',
        params: [txParams]
    });
    let receipt = null;
    while (!receipt) {
        receipt = await window.ethereum.request({
            method: 'eth_getTransactionReceipt',
            params: [txHash]
        });
        if (!receipt) {
            await new Promise(r => setTimeout(r, 1000));
        }
    }
    if (receipt.status === '0x0') {
        throw new Error('交易失败');
    }
    return receipt;
}

// ============ 只读调用 ============

async function ethCall(to, data) {
    const result = await window.ethereum.request({
        method: 'eth_call',
        params: [{ to: to, data: data }, 'latest']
    });
    return result;
}

// ============ Vue 应用 ============

const app = new Vue({
    el: '#app',
    data: {
        account: '',
        activeTab: 'projects',
        projects: [],
        loading: false,
        creating: false,
        createMsg: '',
        newProject: { name: '', description: '', target: 0, days: 7 },
        donationAmounts: {},
        contractAddress: ''
    },
    async mounted() {
        await this.loadContractAddress();
        if (window.ethereum) {
            window.ethereum.on('chainChanged', () => location.reload());
            window.ethereum.on('accountsChanged', () => location.reload());
        }
        if (window.ethereum && window.ethereum.selectedAddress) {
            await this.connectWallet();
        }
    },
    methods: {
        formatEth(wei) {
            if (!wei) return '0.000';
            return (Number(wei) / 1e18).toFixed(3);
        },
        formatTime(seconds) {
            if (seconds <= 0) return '已结束';
            const d = Math.floor(seconds / 86400);
            const h = Math.floor((seconds % 86400) / 3600);
            return d + '天' + h + '小时';
        },
        getStatusClass(p) {
            if (p.ended) return p.success ? 'ended-success' : 'ended-fail';
            return 'active';
        },
        getStatusText(p) {
            if (p.ended) return p.success ? '已成功' : '已失败';
            return '进行中';
        },
        showToast(msg, type) {
            const div = document.createElement('div');
            div.className = 'toast ' + (type || 'info');
            div.textContent = msg;
            document.body.appendChild(div);
            setTimeout(() => div.remove(), 3000);
        },
        async loadContractAddress() {
            try {
                const res = await fetch('/contract-address.json');
                const data = await res.json();
                this.contractAddress = data.address;
                console.log('合约地址:', this.contractAddress);
            } catch (e) {
                console.error('加载合约地址失败', e);
            }
        },
        async connectWallet() {
            if (!window.ethereum) {
                this.showToast('请安装 MetaMask', 'error');
                return;
            }
            try {
                const accounts = await window.ethereum.request({ method: 'eth_requestAccounts' });
                this.account = accounts[0];
                this.showToast('✅ 钱包连接成功', 'success');
                await this.loadProjects();
            } catch (e) {
                console.error('连接钱包失败', e);
                this.showToast('❌ 连接钱包失败: ' + e.message, 'error');
            }
        },
        async loadProjects() {
            if (!this.contractAddress) {
                await this.loadContractAddress();
            }
            if (!this.contractAddress) {
                this.projects = [];
                this.loading = false;
                return;
            }
            this.loading = true;
            try {
                const countHex = await ethCall(this.contractAddress, '0x0716c4cb');
                const count = parseInt(countHex, 16);
                const list = [];
                for (let i = 0; i < count; i++) {
                    const idHex = '0x' + BigInt(i).toString(16).padStart(64, '0');
                    const data = '0x5a28d00e' + idHex.slice(2);
                    const result = await ethCall(this.contractAddress, data);
                    const raw = result.slice(2);
                    const id = parseInt(raw.slice(0, 64), 16);
                    const owner = '0x' + raw.slice(64, 104);
                    const target = parseInt(raw.slice(384, 448), 16);
                    const raised = parseInt(raw.slice(448, 512), 16);
                    const deadline = parseInt(raw.slice(512, 576), 16);
                    const ended = raw.slice(576, 640) !== '0000000000000000000000000000000000000000000000000000000000000000';
                    const success = raw.slice(640, 704) !== '0000000000000000000000000000000000000000000000000000000000000000';
                    const donorCount = parseInt(raw.slice(704, 768), 16);
                    list.push({
                        id: id,
                        owner: owner,
                        name: '项目 #' + id,
                        description: '',
                        target: target,
                        raised: raised,
                        deadline: deadline,
                        ended: ended,
                        success: success,
                        donorCount: donorCount,
                        donors: [],
                        timeRemaining: Math.max(0, deadline - Math.floor(Date.now() / 1000))
                    });
                }
                this.projects = list;
                this.loading = false;
            } catch (e) {
                console.error('加载项目失败', e);
                this.showToast('❌ 加载项目失败: ' + e.message, 'error');
                this.loading = false;
            }
        },
        async createProject() {
            if (!this.account) {
                this.showToast('请先连接钱包', 'error');
                return;
            }
            if (!this.contractAddress) {
                this.showToast('合约地址未加载', 'error');
                return;
            }
            const { name, description, target, days } = this.newProject;
            if (!name || !target || !days) {
                this.showToast('请填写完整信息', 'error');
                return;
            }
            this.creating = true;
            this.createMsg = '';
            try {
                const targetWei = BigInt(Math.floor(parseFloat(target) * 1e18));
                const data = encodeCreateProject(name, description, targetWei, parseInt(days));
                console.log('合约地址:', this.contractAddress);
                console.log('创建数据:', data);
                const receipt = await sendTransaction(this.contractAddress, data, 0);
                console.log('创建成功:', receipt);
                this.createMsg = '✅ 项目创建成功！';
                this.showToast('✅ 项目创建成功！', 'success');
                this.newProject = { name: '', description: '', target: 0, days: 7 };
                await this.loadProjects();
            } catch (e) {
                console.error('创建失败', e);
                this.createMsg = '❌ 创建失败: ' + e.message;
                this.showToast('❌ 创建失败: ' + e.message, 'error');
            }
            this.creating = false;
        },
        async donate(id) {
            const amount = this.donationAmounts[id];
            if (!amount || amount <= 0) {
                this.showToast('请输入捐赠金额', 'error');
                return;
            }
            try {
                const value = BigInt(Math.floor(parseFloat(amount) * 1e18));
                const data = encodeDonate(id);
                await sendTransaction(this.contractAddress, data, value);
                this.donationAmounts[id] = '';
                await this.loadProjects();
                this.showToast('✅ 捐赠成功！', 'success');
            } catch (e) {
                console.error('捐赠失败', e);
                this.showToast('❌ 捐赠失败: ' + e.message, 'error');
            }
        },
        async endProject(id) {
            if (!confirm('确定要结束该项目吗？')) return;
            try {
                const data = encodeEndProject(id);
                await sendTransaction(this.contractAddress, data, 0);
                await this.loadProjects();
                this.showToast('✅ 项目已结束！', 'success');
            } catch (e) {
                console.error('结束失败', e);
                this.showToast('❌ 结束失败: ' + e.message, 'error');
            }
        },
        async refund(id) {
            if (!confirm('确定要退款吗？')) return;
            try {
                const data = encodeRefund(id);
                await sendTransaction(this.contractAddress, data, 0);
                await this.loadProjects();
                this.showToast('✅ 退款成功！', 'success');
            } catch (e) {
                console.error('退款失败', e);
                this.showToast('❌ 退款失败: ' + e.message, 'error');
            }
        },
        async withdraw(id) {
            if (!confirm('确定要提取资金吗？')) return;
            try {
                const data = encodeWithdraw(id);
                await sendTransaction(this.contractAddress, data, 0);
                await this.loadProjects();
                this.showToast('✅ 提取成功！', 'success');
            } catch (e) {
                console.error('提取失败', e);
                this.showToast('❌ 提取失败: ' + e.message, 'error');
            }
        }
    }
});
