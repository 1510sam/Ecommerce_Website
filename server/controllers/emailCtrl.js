const nodemailer = require("nodemailer");
const dotenv = require("dotenv");

dotenv.config();

const SUBJECT = "Bạn đã đặt hàng thành công tại Electro Tech";

const itemsHtml = (orderItems, imageSrc) =>
  orderItems
    .map(
      (order, index) => `
        <div style="margin-bottom: 20px; border-bottom: 1px solid #ddd; padding-bottom: 10px;">
            ${imageSrc(order, index)}
            <div>
                <div>Số lượng: <b>${order.amount}</b></div>
                <div>Giá: <b>${order.price.toLocaleString()} VNĐ</b></div>
            </div>
        </div>
      `,
    )
    .join("");

const wrapHtml = (list) => `
  <h2>Chi tiết đơn hàng của bạn</h2>
  ${list}
  <p>Cảm ơn bạn đã tin tưởng mua sắm tại Electro Tech!</p>
`;

// Cách 1 (production trên Render free): gửi qua HTTP API của Brevo (cổng 443, không bị chặn)
const sendViaBrevo = async (email, orderItems) => {
  const list = itemsHtml(orderItems, (order) =>
    /^https?:\/\//.test(order.image)
      ? `<img src="${order.image}" alt="product image" style="width: 120px; height: auto; margin-bottom: 10px;" />`
      : "",
  );

  const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: {
      "api-key": process.env.BREVO_API_KEY,
      "content-type": "application/json",
      accept: "application/json",
    },
    body: JSON.stringify({
      sender: { name: "Electro Tech", email: process.env.MAIL_ACCOUNT },
      to: [{ email }],
      subject: SUBJECT,
      htmlContent: wrapHtml(list),
    }),
  });

  if (!res.ok) {
    throw new Error(`Brevo ${res.status}: ${await res.text()}`);
  }
  console.log("Message sent via Brevo");
};

// Cách 2 (chạy local / host cho phép SMTP): Gmail SMTP như cũ
const sendViaSmtp = async (email, orderItems) => {
  const transporter = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    connectionTimeout: 10000, // tránh treo lâu khi cổng bị chặn
    greetingTimeout: 10000,
    socketTimeout: 15000,
    auth: {
      user: process.env.MAIL_ACCOUNT,
      pass: process.env.MAIL_PASSWORD,
    },
  });

  const attachImages = [];
  const list = itemsHtml(orderItems, (order, index) => {
    const cid = `product_${index}@electro`;
    attachImages.push({
      filename: `product_${index}.jpg`,
      path: order.image, // URL hoặc đường dẫn ảnh
      cid,
    });
    return `<img src="cid:${cid}" alt="product image" style="width: 120px; height: auto; margin-bottom: 10px;" />`;
  });

  const info = await transporter.sendMail({
    from: process.env.MAIL_ACCOUNT,
    to: email,
    subject: SUBJECT,
    html: wrapHtml(list),
    attachments: attachImages,
  });

  console.log("Message sent:", info.messageId);
};

// Hàm này không bao giờ throw: lỗi mail không được ảnh hưởng đến đơn hàng
const sendEmailCreateOrder = async (email, orderItems) => {
  if (!email || !Array.isArray(orderItems) || orderItems.length === 0) return;

  try {
    if (process.env.BREVO_API_KEY) {
      await sendViaBrevo(email, orderItems);
    } else {
      await sendViaSmtp(email, orderItems);
    }
  } catch (error) {
    console.error("Send mail failed:", error.message);
  }
};

module.exports = {
  sendEmailCreateOrder,
};
