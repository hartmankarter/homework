const express = require('express');
const cors = require('cors');
const { ethers } = require('ethers');

const app = express();
app.use(cors());
app.use(express.json());

// ============================================================
// 配置
// ============================================================

const CONTRACT_ADDRESS = '0x5FbDB2315678afecb367f032d93F642f64180aa3';
const RPC_URL = 'http://127.0.0.1:8545';

// Hardhat 默认第一个账户的私钥
const PRIVATE_KEY = '0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80';

// 合约 ABI
const ABI = [
    "function getProjectsCount() view returns (uint256)",
    "function getProject(uint256) view returns (uint256,address,string,string,uint256,uint256,uint256,bool,bool,uint256)",
    "function getDonors(uint256) view returns (address[])",
    "function getTimeRemaining(uint256) view returns (int256)",
    "function createProject(string,string,uint256,uint256) returns (uint256)",
    "function donate(uint256) payable",
    "function endProject(uint256)",
    "function refund(uint256)",
    "function withdraw(uint256)"
];

// ============================================================
// 初始化 Provider 和 Wallet
// ============================================================

const provider = new ethers.JsonRpcProvider(RPC_URL);
const wallet = new ethers.Wallet(PRIVATE_KEY, provider);
const contract = new ethers.Contract(CONTRACT_ADDRESS, ABI, wallet);

console.log('后端代理启动，使用账户:', wallet.address);
console.log('合约地址:', CONTRACT_ADDRESS);

// ============================================================
// API 接口
// ============================================================

// 获取账户地址（前端用来显示）
app.get('/api/account', (req, res) => {
    res.json({ account: wallet.address });
});

// 获取项目列表
app.get('/api/projects', async (req, res) => {
    try {
        const count = await contract.getProjectsCount();
        const list = [];
        for (let i = 0; i < count; i++) {
            const p = await contract.getProject(i);
            const donors = await contract.getDonors(i);
            const timeRemaining = await contract.getTimeRemaining(i);
            list.push({
                id: Number(p[0]),
                owner: p[1],
                name: p[2],
                description: p[3],
                target: p[4].toString(),
                raised: p[5].toString(),
                deadline: Number(p[6]),
                ended: p[7],
                success: p[8],
                donorCount: Number(p[9]),
                donors: donors,
                timeRemaining: Number(timeRemaining)
            });
        }
        res.json({ success: true, projects: list });
    } catch (e) {
        console.error('获取项目失败:', e);
        res.status(500).json({ success: false, error: e.message });
    }
});

// 创建项目
app.post('/api/create-project', async (req, res) => {
    const { name, description, target, days } = req.body;
    if (!name || !description || !target || !days) {
        return res.status(400).json({ success: false, error: '参数不完整' });
    }
    try {
        const tx = await contract.createProject(
            name,
            description,
            ethers.parseEther(String(target)),
            Number(days)
        );
        const receipt = await tx.wait();
        res.json({ success: true, txHash: receipt.hash });
    } catch (e) {
        console.error('创建项目失败:', e);
        res.status(500).json({ success: false, error: e.message });
    }
});

// 捐赠
app.post('/api/donate', async (req, res) => {
    const { projectId, amount } = req.body;
    if (projectId === undefined || !amount) {
        return res.status(400).json({ success: false, error: '参数不完整' });
    }
    try {
        const tx = await contract.donate(Number(projectId), {
            value: ethers.parseEther(String(amount))
        });
        const receipt = await tx.wait();
        res.json({ success: true, txHash: receipt.hash });
    } catch (e) {
        console.error('捐赠失败:', e);
        res.status(500).json({ success: false, error: e.message });
    }
});

// 结束项目
app.post('/api/end-project', async (req, res) => {
    const { projectId } = req.body;
    if (projectId === undefined) {
        return res.status(400).json({ success: false, error: '参数不完整' });
    }
    try {
        const tx = await contract.endProject(Number(projectId));
        const receipt = await tx.wait();
        res.json({ success: true, txHash: receipt.hash });
    } catch (e) {
        console.error('结束项目失败:', e);
        res.status(500).json({ success: false, error: e.message });
    }
});

// 退款
app.post('/api/refund', async (req, res) => {
    const { projectId } = req.body;
    if (projectId === undefined) {
        return res.status(400).json({ success: false, error: '参数不完整' });
    }
    try {
        const tx = await contract.refund(Number(projectId));
        const receipt = await tx.wait();
        res.json({ success: true, txHash: receipt.hash });
    } catch (e) {
        console.error('退款失败:', e);
        res.status(500).json({ success: false, error: e.message });
    }
});

// 提取资金
app.post('/api/withdraw', async (req, res) => {
    const { projectId } = req.body;
    if (projectId === undefined) {
        return res.status(400).json({ success: false, error: '参数不完整' });
    }
    try {
        const tx = await contract.withdraw(Number(projectId));
        const receipt = await tx.wait();
        res.json({ success: true, txHash: receipt.hash });
    } catch (e) {
        console.error('提取资金失败:', e);
        res.status(500).json({ success: false, error: e.message });
    }
});

// ============================================================
// 启动服务器
// ============================================================

const PORT = 3001;
app.listen(PORT, () => {
    console.log('后端代理运行在: http://localhost:' + PORT);
});
