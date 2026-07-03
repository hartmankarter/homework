const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("Crowdfunding", function () {
    let crowdfunding, owner, donor1, donor2;

    beforeEach(async function () {
        [owner, donor1, donor2] = await ethers.getSigners();
        const Crowdfunding = await ethers.getContractFactory("Crowdfunding");
        crowdfunding = await Crowdfunding.deploy();
        await crowdfunding.waitForDeployment();
    });

    it("应该创建项目成功", async function () {
        await crowdfunding.createProject("众筹项目1", "描述", 1000, 7);
        const count = await crowdfunding.getProjectsCount();
        expect(count).to.equal(1);
    });

    it("应该捐赠成功", async function () {
        await crowdfunding.createProject("众筹项目1", "描述", 1000, 7);
        await crowdfunding.connect(donor1).donate(0, { value: 500 });
        const project = await crowdfunding.getProject(0);
        expect(project.raised).to.equal(500);
    });

    it("项目到期后应结束", async function () {
        // durationDays 传 1 天
        await crowdfunding.createProject("众筹项目1", "描述", 1000, 1);
        await crowdfunding.connect(donor1).donate(0, { value: 500 });
        // 增加 2 天让截止日期已过
        await ethers.provider.send("evm_increaseTime", [2 * 24 * 60 * 60]);
        await ethers.provider.send("evm_mine", []);
        await crowdfunding.endProject(0);
        const project = await crowdfunding.getProject(0);
        expect(project.ended).to.equal(true);
    });
});
