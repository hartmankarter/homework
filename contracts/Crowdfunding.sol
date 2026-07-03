// SPDX-License-Identifier: GPL-3.0
pragma solidity ^0.8.19;

contract Crowdfunding {
    struct Project {
        uint256 id;
        address payable owner;
        string name;
        string description;
        uint256 target;
        uint256 raised;
        uint256 deadline;
        bool ended;
        bool success;
        uint256 donorCount;
        mapping(address => uint256) donations;
        address[] donors;
    }

    Project[] public projects;
    uint256 public projectCount;

    event ProjectCreated(uint256 id, address owner, string name, uint256 target, uint256 deadline);
    event DonationMade(uint256 projectId, address donor, uint256 amount);
    event ProjectEnded(uint256 projectId, bool success);
    event Refunded(uint256 projectId, address donor, uint256 amount);
    event Withdrawn(uint256 projectId, address owner, uint256 amount);

    function createProject(
        string memory _name,
        string memory _description,
        uint256 _target,
        uint256 _durationDays
    ) public returns (uint256) {
        require(_target > 0, "Target must be > 0");
        require(_durationDays > 0, "Duration must be > 0");

        uint256 id = projectCount;
        Project storage p = projects.push();
        p.id = id;
        p.owner = payable(msg.sender);
        p.name = _name;
        p.description = _description;
        p.target = _target;
        p.raised = 0;
        p.deadline = block.timestamp + _durationDays * 1 days;
        p.ended = false;
        p.success = false;
        p.donorCount = 0;

        projectCount++;
        emit ProjectCreated(id, msg.sender, _name, _target, p.deadline);
        return id;
    }

    function donate(uint256 _projectId) public payable {
        require(_projectId < projectCount, "Project not found");
        Project storage p = projects[_projectId];
        require(!p.ended, "Project ended");
        require(block.timestamp < p.deadline, "Deadline passed");
        require(msg.value > 0, "Must send ETH");

        if (p.donations[msg.sender] == 0) {
            p.donors.push(msg.sender);
            p.donorCount++;
        }
        p.donations[msg.sender] += msg.value;
        p.raised += msg.value;

        emit DonationMade(_projectId, msg.sender, msg.value);
    }

    // 结束项目：只标记状态，不转移资金
    function endProject(uint256 _projectId) public {
        require(_projectId < projectCount, "Project not found");
        Project storage p = projects[_projectId];
        require(!p.ended, "Already ended");
        require(block.timestamp >= p.deadline, "Deadline not reached");

        p.ended = true;
        p.success = p.raised >= p.target;

        emit ProjectEnded(_projectId, p.success);
    }

    // 项目成功后，发起人提取所有资金
    function withdraw(uint256 _projectId) public {
        require(_projectId < projectCount, "Project not found");
        Project storage p = projects[_projectId];
        require(p.ended, "Project not ended");
        require(p.success, "Project failed, use refund instead");
        require(msg.sender == p.owner, "Only owner can withdraw");
        require(p.raised > 0, "No funds to withdraw");

        uint256 amount = p.raised;
        p.raised = 0;
        p.owner.transfer(amount);
        emit Withdrawn(_projectId, p.owner, amount);
    }

    // 项目失败后，捐赠者退款
    function refund(uint256 _projectId) public {
        require(_projectId < projectCount, "Project not found");
        Project storage p = projects[_projectId];
        require(p.ended, "Project not ended");
        require(!p.success, "Project succeeded, use withdraw instead");
        require(p.donations[msg.sender] > 0, "No donation to refund");

        uint256 amount = p.donations[msg.sender];
        p.donations[msg.sender] = 0;
        p.raised -= amount;
        payable(msg.sender).transfer(amount);

        emit Refunded(_projectId, msg.sender, amount);
    }

    // ===== 查询函数 =====

    function getProject(uint256 _projectId) public view returns (
        uint256 id,
        address owner,
        string memory name,
        string memory description,
        uint256 target,
        uint256 raised,
        uint256 deadline,
        bool ended,
        bool success,
        uint256 donorCount
    ) {
        require(_projectId < projectCount, "Project not found");
        Project storage p = projects[_projectId];
        return (
            p.id,
            p.owner,
            p.name,
            p.description,
            p.target,
            p.raised,
            p.deadline,
            p.ended,
            p.success,
            p.donorCount
        );
    }

    function getDonors(uint256 _projectId) public view returns (address[] memory) {
        require(_projectId < projectCount, "Project not found");
        return projects[_projectId].donors;
    }

    function getDonation(uint256 _projectId, address _donor) public view returns (uint256) {
        require(_projectId < projectCount, "Project not found");
        return projects[_projectId].donations[_donor];
    }

    function getProjectsCount() public view returns (uint256) {
        return projectCount;
    }

    function getTimeRemaining(uint256 _projectId) public view returns (int256) {
        require(_projectId < projectCount, "Project not found");
        Project storage p = projects[_projectId];
        if (p.ended) return 0;
        return int256(p.deadline) - int256(block.timestamp);
    }
}
