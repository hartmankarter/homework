const { buildModule } = require("@nomicfoundation/hardhat-ignition/modules");

const AdoptionModule = buildModule("AdoptionModule", (m) => {
  const adoption = m.contract("Adoption", []);
  return { adoption };
});

module.exports = AdoptionModule;
