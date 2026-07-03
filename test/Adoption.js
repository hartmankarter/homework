const { expect } = require("chai");
const { ethers } = require("hardhat");

describe("Adoption", function () {
  let adoption;
  let owner;
  let addr1;
  let addr2;

  beforeEach(async function () {
    const Adoption = await ethers.getContractFactory("Adoption");
    [owner, addr1, addr2] = await ethers.getSigners();
    adoption = await Adoption.deploy();
    await adoption.waitForDeployment();
  });

  describe("adopt", function () {
    it("should adopt a pet", async function () {
      const petId = 0;
      await adoption.connect(addr1).adopt(petId);
      const adopter = await adoption.adopters(petId);
      expect(adopter).to.equal(addr1.address);
    });

    it("should not allow adopting the same pet twice", async function () {
      const petId = 0;
      await adoption.connect(addr1).adopt(petId);
      await expect(adoption.connect(addr2).adopt(petId)).to.be.revertedWith("This pet has already been adopted");
    });
  });

  describe("getAdopters", function () {
    it("should return all adopters", async function () {
      await adoption.connect(addr1).adopt(0);
      await adoption.connect(addr2).adopt(1);
      const adopters = await adoption.getAdopters();
      expect(adopters[0]).to.equal(addr1.address);
      expect(adopters[1]).to.equal(addr2.address);
    });
  });
});
