using System;
using System.Drawing;
using System.Windows.Forms;

namespace PaymentGo
{
    // No embedded login browser, cached account or credential field. Authentication starts
    // in the approved browser. The native desktop acts on its own button events only.
    internal sealed class SignInView : UserControl
    {
        internal Button Continue { get; private set; }
        private readonly Panel card;
        private readonly Label summary, message;
        private readonly float scale;

        internal SignInView()
        {
            Dock = DockStyle.Fill;
            AutoScaleMode = AutoScaleMode.None;
            BackColor = Color.FromArgb(245, 248, 250);
            using (var graphics = CreateGraphics()) scale = graphics.DpiX / 96f;
            AutoScroll = true;
            card = new Panel { BackColor = Color.White, Size = new Size(Px(462), Px(408)) };
            card.Paint += (s, e) => ControlPaint.DrawBorder(e.Graphics, card.ClientRectangle,
                Color.FromArgb(217, 226, 234), ButtonBorderStyle.Solid);
            Controls.Add(card);
            var ink = Color.FromArgb(21, 43, 68);
            var teal = Color.FromArgb(16, 97, 122);
            var badge = Caption("P", 40, 39, 33, 33, 16, true, Color.White);
            badge.BackColor = Color.FromArgb(26, 78, 117);
            badge.TextAlign = ContentAlignment.MiddleCenter;
            Caption("PaymentGo", 83, 37, 190, 36, 14, true, ink);
            var uat = Caption("UAT  0.3.0", 303, 40, 118, 31, 9, false, teal);
            uat.TextAlign = ContentAlignment.MiddleRight;
            Caption("登录团队工作台", 38, 100, 387, 47, 20, true, ink);
            summary = Caption("", 40, 157, 383, 51, 10, false, Color.FromArgb(76, 99, 120));
            Continue = new Button {
                Name = "EnterpriseSignIn", AccessibleName = "使用企业账号登录",
                Font = new Font("Microsoft YaHei UI", 11f, FontStyle.Regular),
                Location = new Point(Px(40), Px(229)), Size = new Size(Px(382), Px(46)),
                FlatStyle = FlatStyle.Flat, BackColor = teal, ForeColor = Color.White,
                UseVisualStyleBackColor = false, TabIndex = 0
            };
            Continue.FlatAppearance.BorderSize = 0;
            card.Controls.Add(Continue);
            message = Caption("", 40, 286, 383, 59, 9, false, Color.FromArgb(144, 77, 26));
            Caption("登录凭据仅由本机主进程管理", 40, 350, 383, 26, 9, false, Color.FromArgb(92, 111, 128));
            SizeChanged += (s, e) => CenterCard();
            CenterCard();
        }

        private int Px(int size) { return (int)Math.Round(size * scale); }

        private void CenterCard()
        {
            card.Location = new Point(Math.Max(0, (ClientSize.Width - card.Width) / 2),
                Math.Max(0, (ClientSize.Height - card.Height) / 2));
        }

        private Label Caption(string text, int x, int y, int width, int height, float points, bool bold, Color color)
        {
            var label = new Label {
                Text = text, Location = new Point(Px(x), Px(y)), Size = new Size(Px(width), Px(height)),
                Font = new Font("Microsoft YaHei UI", points, bold ? FontStyle.Bold : FontStyle.Regular),
                TextAlign = ContentAlignment.MiddleLeft, AutoSize = false, UseMnemonic = false, ForeColor = color
            };
            card.Controls.Add(label);
            return label;
        }

        internal void UpdateState(string phase, string reason)
        {
            string action = "使用企业账号登录";
            string info = "将在系统浏览器中打开企业登录页。完成授权后，回到此窗口继续。";
            string notice = "";
            bool enabled = true;
            switch (phase)
            {
                case "unconfigured":
                    action = "等待配置企业登录";
                    info = "这台电脑尚未配置受信任的登录服务。";
                    notice = "请联系管理员配置 PaymentGo UAT 登录地址，完成后重新打开应用。";
                    enabled = false;
                    break;
                case "waiting":
                    action = "取消登录";
                    info = "请在系统浏览器中完成授权。如果浏览器询问是否返回 PaymentGo，请确认该操作。";
                    break;
                case "exchanging":
                    action = "取消登录";
                    info = "已返回应用，正在核验此次授权和账号信息…";
                    break;
                case "loading":
                    action = "正在打开工作台…";
                    info = "身份已确认，正在打开此账号的本地会话和工作区。";
                    enabled = false;
                    break;
                case "ending":
                    action = "正在退出…";
                    info = "正在关闭本次会话的后台服务和门户标签。";
                    enabled = false;
                    break;
                case "failed":
                    action = "重新登录";
                    notice = reason == "login_expired" ? "本次登录已过期，请重新发起。" :
                        reason == "start_failed" ? "无法打开登录页，请检查默认浏览器与企业登录配置。" :
                        "未能确认登录。请检查企业网络及授权状态后重试。";
                    break;
                default:
                    if (reason == "revoke_unconfirmed") notice = "本机账号已清除，服务器注销结果尚未确认。";
                    if (reason == "session_revoked" || reason == "session_expired" || reason == "account_changed")
                        notice = "当前登录已失效，请重新确认账号。";
                    break;
            }
            summary.Text = info;
            message.Text = notice;
            Continue.Text = Continue.AccessibleName = action;
            Continue.Enabled = enabled;
        }
    }
}
