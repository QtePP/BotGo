#if !PAYMENTGO_UAT
using System;
using System.Collections.Generic;
using System.IO;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using Microsoft.Win32.SafeHandles;

namespace PaymentGo
{
    // Only the two opt-in test roles have a file handoff. Events convey readiness,
    // never data. Both processes must have opened this run before the first write.
    internal sealed class PairTest : IDisposable
    {
        private const string Peer = @"[0-9a-f]{8}-[0-9a-f]{4}";
        private const string Id = @"[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}";
        private static readonly string[] Kinds = { "peer", "offer", "receipt" };
        private readonly string folder;
        private readonly Dictionary<string, EventWaitHandle> signals = new Dictionary<string, EventWaitHandle>();
        private readonly HashSet<string> done = new HashSet<string>();
        internal string Role { get; private set; }
        internal bool Complete { get { return done.Count == Kinds.Length; } }
        internal bool PeerDone { get { return done.Contains("peer"); } }
        internal bool OfferDone { get { return done.Contains("offer"); } }
        internal bool ReceiptDone { get { return done.Contains("receipt"); } }

        internal PairTest(string role, string output)
        {
            Role = role;
            var current = new DirectoryInfo(output);
            if ((role != "A" && role != "B") || current.Name != role || current.Parent == null ||
                current.Parent.Parent == null || output.StartsWith(@"\\", StringComparison.Ordinal) ||
                new DriveInfo(current.Root.FullName).DriveType != DriveType.Fixed)
                throw new InvalidDataException();
            folder = current.Parent.FullName;
            ValidateDirectory(current);
        }

        private static void ValidateDirectory(DirectoryInfo directory)
        {
            for (var current = directory; current != null; current = current.Parent)
                if (!current.Exists || (current.Attributes & FileAttributes.ReparsePoint) != 0)
                    throw new InvalidDataException();
        }

        internal void Open()
        {
            string prefix;
            using (var sha = SHA256.Create())
                prefix = @"Local\PaymentGo-Pair-" + BitConverter.ToString(sha.ComputeHash(Encoding.Unicode.GetBytes(folder.ToUpperInvariant())));
            foreach (string key in new[] { "A", "B", "peer", "offer", "receipt" })
                signals.Add(key, new EventWaitHandle(false, EventResetMode.ManualReset, prefix + "-" + key));
            if (signals[Role].WaitOne(0)) throw new InvalidDataException();
            foreach (string kind in Kinds)
            {
                string file = FileName(kind);
                if (signals[kind].WaitOne(0) || File.Exists(file) || File.Exists(file + ".tmp")) throw new InvalidDataException();
            }
            signals[Role].Set();
        }

        private string FileName(string kind)
        {
            switch (kind)
            {
                case "peer": return Path.Combine(folder, "pg-peer.code");
                case "offer": return Path.Combine(folder, "pg-offer.code");
                case "receipt": return Path.Combine(folder, "pg-receipt.code");
                default: throw new InvalidDataException();
            }
        }

        private void CheckDirection(string kind, bool writing)
        {
            if (kind == null || !Array.Exists(Kinds, item => item == kind) || done.Contains(kind) ||
                writing != ((Role == "A") == (kind == "offer"))) throw new InvalidDataException();
        }

        private static void CheckCode(string kind, string code)
        {
            string pattern = kind == "peer" ? Peer : @"PGX1\." + (kind == "offer" ? "H" : "R") +
                @"\.PG-251\." + Peer + @"\." + Peer + @"\." + Id;
            if (code == null || code.Length != (kind == "peer" ? 13 : 78) || !Regex.IsMatch(code, @"\A" + pattern + @"\z"))
                throw new InvalidDataException();
        }

        internal static bool ContainsCode(string text)
        {
            return Regex.IsMatch(text, Peer, RegexOptions.IgnoreCase) || text.IndexOf("PGX1.", StringComparison.OrdinalIgnoreCase) >= 0;
        }

        internal bool Publish(string kind, string code)
        {
            CheckDirection(kind, true);
            CheckCode(kind, code);
            if (!signals[Role == "A" ? "B" : "A"].WaitOne(0)) return false;
            ValidateDirectory(new DirectoryInfo(folder));
            string file = FileName(kind);
            byte[] data = Encoding.ASCII.GetBytes(code);
            using (var temp = new FileStream(file + ".tmp", FileMode.CreateNew, FileAccess.Write, FileShare.None))
            {
                temp.Write(data, 0, data.Length);
                temp.Flush(true);
            }
            File.Move(file + ".tmp", file);
            done.Add(kind);
            signals[kind].Set();
            return true;
        }

        internal string Receive(string kind)
        {
            CheckDirection(kind, false);
            if (!signals[kind].WaitOne(0)) return null;
            ValidateDirectory(new DirectoryInfo(folder));
            string file = FileName(kind);
            // OPEN_REPARSE_POINT avoids following a replaced link. Only a single-link
            // local file with the exact expected size is eligible for reading.
            using (var handle = CreateFile(file, 0x80000000, 1, IntPtr.Zero, 3, 0x00200000, IntPtr.Zero))
            {
                FileInfoNative info;
                int expected = kind == "peer" ? 13 : 78;
                if (handle.IsInvalid || !GetFileInformationByHandle(handle, out info) || info.Links != 1 ||
                    (info.Attributes & (FileAttributes.ReparsePoint | FileAttributes.Directory)) != 0 ||
                    info.High != 0 || info.Low != expected) throw new InvalidDataException();
                using (var input = new FileStream(handle, FileAccess.Read))
                using (var reader = new BinaryReader(input))
                {
                    string code = Encoding.ASCII.GetString(reader.ReadBytes(expected));
                    CheckCode(kind, code);
                    done.Add(kind);
                    return code;
                }
            }
        }

        public void Dispose()
        {
            foreach (var signal in signals.Values) signal.Dispose();
        }

        [StructLayout(LayoutKind.Sequential)]
        private struct FileInfoNative
        {
            public FileAttributes Attributes;
            public uint CreatedLow, CreatedHigh, AccessLow, AccessHigh, ModifiedLow, ModifiedHigh;
            public uint Volume, High, Low, Links, IndexHigh, IndexLow;
        }

        [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
        private static extern SafeFileHandle CreateFile(string name, uint access, uint share, IntPtr security, uint mode, uint flags, IntPtr template);
        [DllImport("kernel32.dll", SetLastError = true)]
        private static extern bool GetFileInformationByHandle(SafeFileHandle handle, out FileInfoNative info);
    }
}
#endif
