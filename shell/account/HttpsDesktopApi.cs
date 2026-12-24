// UAT HTTPS adapter. The deployment owns the fixed origin and the server-side client registration.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Net;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using System.Web.Script.Serialization;

namespace PaymentGo.DesktopMvp
{
    internal sealed partial class HttpsDesktopApi : IDesktopApi, IDisposable
    {
        private readonly Uri authRoot;
        private readonly HttpClient http;
        private static readonly Regex Origin = new Regex(@"\Ahttps://[A-Za-z0-9.-]+(?::[0-9]{1,5})?/?\z",
            RegexOptions.CultureInvariant | RegexOptions.IgnoreCase);
        private static readonly Regex Bearer = new Regex(@"\A[A-Za-z0-9._~+/-]+=*\z", RegexOptions.CultureInvariant);

        // Construct from fixed, approved native configuration only, never from a URL/message/CLI argument.
        internal HttpsDesktopApi(Uri approvedOrigin)
        {
            if (approvedOrigin == null || !approvedOrigin.IsAbsoluteUri ||
                approvedOrigin.Scheme != Uri.UriSchemeHttps || approvedOrigin.HostNameType != UriHostNameType.Dns ||
                approvedOrigin.IsLoopback || approvedOrigin.UserInfo != "" || approvedOrigin.AbsolutePath != "/" ||
                approvedOrigin.Query != "" || approvedOrigin.Fragment != "" || approvedOrigin.Port < 1 ||
                !Origin.IsMatch(approvedOrigin.OriginalString))
                throw new ArgumentException("approved_https_origin_required");
            authRoot = new Uri(approvedOrigin, "/paymentgo/auth/");
            http = new HttpClient(new HttpClientHandler {
                AllowAutoRedirect = false, UseCookies = false, UseDefaultCredentials = false,
                CheckCertificateRevocationList = true
            }) { Timeout = TimeSpan.FromSeconds(15), MaxResponseContentBufferSize = 65536 };
        }

        private static Uri StartUri(Uri authRoot, string instanceId, string state, string challenge)
        {
            return new Uri(authRoot, "desktop/start?client_id=paymentgo-uat&instanceId=" +
                Uri.EscapeDataString(instanceId) + "&state=" + Uri.EscapeDataString(state) +
                "&code_challenge_method=S256&code_challenge=" + Uri.EscapeDataString(challenge));
        }

        public void OpenLogin(string instanceId, string state, string challenge)
        {
            var target = StartUri(authRoot, instanceId, state, challenge);
            using (var opened = Process.Start(new ProcessStartInfo(target.AbsoluteUri) { UseShellExecute = true })) { }
        }

        private async Task<string> Request(HttpMethod method, string path, string token, object body)
        {
            using (var msg = new HttpRequestMessage(method, new Uri(authRoot, path)))
            {
                if (path != "desktop/exchange")
                {
                    if (token == null || !Bearer.IsMatch(token)) throw new InvalidOperationException("invalid_grant");
                    msg.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
                }
                msg.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("application/json"));
                if (body != null)
                    msg.Content = new StringContent(new JavaScriptSerializer().Serialize(body), Encoding.UTF8, "application/json");
                using (var res = await http.SendAsync(msg))
                {
                    if (res.StatusCode == HttpStatusCode.Unauthorized) throw new UnauthorizedAccessException();
                    if (path == "logout" && res.StatusCode == HttpStatusCode.NoContent) return null;
                    if (path == "logout" || res.StatusCode != HttpStatusCode.OK || res.Content == null ||
                        res.Content.Headers.ContentType == null || !String.Equals(res.Content.Headers.ContentType.MediaType,
                        "application/json", StringComparison.OrdinalIgnoreCase)) throw new InvalidOperationException();
                    return await res.Content.ReadAsStringAsync();
                }
            }
        }

        // Read the declared wire types without coercing a numeric id or a string lifetime.
        private static Dictionary<string, object> Fields(string json)
        {
            var data = new JavaScriptSerializer().DeserializeObject(json) as Dictionary<string, object>;
            if (data == null) throw new InvalidOperationException("invalid_response");
            return data;
        }

        public async Task<Grant> RedeemAsync(string instanceId, string state, string nonce, string verifier)
        {
            string json = await Request(HttpMethod.Post, "desktop/exchange", null,
                new { client_id = "paymentgo-uat", instanceId, state, nonce, code_verifier = verifier });
            var data = Fields(json);
            object token, lifetime;
            data.TryGetValue("accessToken", out token);
            data.TryGetValue("expiresIn", out lifetime);
            // Keep a returned token available for immediate revocation even on a malformed lifetime.
            return new Grant { accessToken = token as string, expiresIn = lifetime is int ? (int)lifetime : 0 };
        }

        public async Task<Person> MeAsync(string token)
        {
            string json = await Request(HttpMethod.Get, "me", token, null);
            var data = Fields(json);
            object id, name;
            data.TryGetValue("id", out id);
            data.TryGetValue("displayName", out name);
            return new Person { id = id as string, displayName = name as string };
        }

        public async Task RevokeAsync(string token) { await Request(HttpMethod.Post, "logout", token, null); }
        public void Dispose() { http.Dispose(); }
    }
}
