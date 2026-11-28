const { AppError } = require("../utils/errors");

class SupportChatService {
  constructor(repository) {
    this.repository = repository;
  }

  async requireCustomer(customerId) {
    const customer = await this.repository.getUserById(customerId);
    if (!customer || customer.role !== "customer") {
      throw new AppError(404, "Customer conversation not found.", "CUSTOMER_NOT_FOUND");
    }
    return customer;
  }

  async customerMessages(customer, after) {
    const messages = await this.repository.listSupportMessages(customer.id, after);
    const adminMessageIds = messages
      .filter((message) => message.senderRole === "admin")
      .map((message) => message.id);
    if (adminMessageIds.length) {
      await this.repository.markSupportMessagesRead(customer.id, "admin", adminMessageIds);
    }
    return messages;
  }

  sendCustomerMessage(customer, body) {
    return this.repository.createSupportMessage({
      customerId: customer.id,
      senderId: customer.id,
      senderRole: "customer",
      body: body.trim()
    });
  }

  listConversations() {
    return this.repository.listSupportConversations();
  }

  async adminMessages(customerId, after) {
    await this.requireCustomer(customerId);
    const messages = await this.repository.listSupportMessages(customerId, after);
    const customerMessageIds = messages
      .filter((message) => message.senderRole === "customer")
      .map((message) => message.id);
    if (customerMessageIds.length) {
      await this.repository.markSupportMessagesRead(customerId, "customer", customerMessageIds);
    }
    return messages;
  }

  async sendAdminMessage(customerId, admin, body) {
    await this.requireCustomer(customerId);
    return this.repository.createSupportMessage({
      customerId,
      senderId: admin.id,
      senderRole: "admin",
      body: body.trim()
    });
  }
}

module.exports = { SupportChatService };
