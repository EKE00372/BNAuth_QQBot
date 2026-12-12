using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Data;
using System.Drawing;
using System.Linq;
using System.Text;
using System.Threading.Tasks;
using System.Windows.Forms;
using System.IO;
using System.Web;
using System.Net;
using System.Threading;
using System.Text.RegularExpressions;
using Lagrange.Core;
using Lagrange.Core.Common;
using System.Text.Json.Serialization;
using System.Text.Json;
using Lagrange.Core.Common.Interface;
using Lagrange.Core.Common.Interface.Api;
using Lagrange.Core.Common.Entity;
using Sora.Interfaces;
using Sora.Net.Config;
using Sora;
using Sora.Util;
using YukariToolBox.LightLog;
using Sora.Entities.Info;
using Sora.Entities.Segment;
//using QQProtocol.Packet;
//using QQProtocol.Event;
//using QQProtocol.Model;
//using System.Diagnostics;


//using net.mamoe.mirai;
//using net.mamoe.mirai.contact;
//using net.mamoe.mirai.message;
//using net.mamoe.mirai.message.data;
//using net.mamoe.mirai.@event;
//using net.mamoe.mirai.utils;
//using net.mamoe.mirai.qqandroid;
//using Group = net.mamoe.mirai.contact.Group;
//using kotlinx.coroutines;
//using System.Security.Cryptography;
//using System.Reflection;
//using net.mamoe.mirai.auth;
//using xyz.cssxsh.mirai.tool;

namespace SmartQQTest
{
    public partial class Form1 : Form
    {
        public Form1()
        {
            InitializeComponent();




            InitList();



            this.FormClosing += Form1_FormClosing;

            this.button2.Enabled = false;


            this.button7.Enabled = false;

            //    this.button7.Visible = false;

            // this.button2.Visible = false;

            this.button4.Enabled = false;

            this.button5.Enabled = false;

            this.button6.Enabled = false;

            //  this.textBox2.Enabled = false;

            this.textBox3.Enabled = false;

            // this.textBox1.Visible = false;




            init();
        }



        //private QQProtocol.QQClient mProtocol;
        //public QQProtocol.QQClient Protocol
        //{
        //    get { return mProtocol; }
        //}


        //private Process javaProcess;


        private HashSet<uint> currentDiscussList = new HashSet<uint>();
        private HashSet<uint> currentGroupList = new HashSet<uint>();

        public class Account
        {
            //public string QQ { get; set; }

            //public string PassWord { get; set; }

            public string IP { get; set; }

            public ushort Port { get; set; }

            public string Token { get; set; }

        }


        private int LoginCount = 0;


        public void init()
        {
            try
            {

                try
                {

                    if (File.Exists("account.json"))
                    {

                        Account account = Newtonsoft.Json.JsonConvert.DeserializeObject<Account>(File.ReadAllText("account.json"));

                        this.textBox8.Text = account.IP;
                        this.textBox9.Text = account.Port.ToString();
                        this.textBox10.Text = account.Token;

                    }

                }
                catch
                {

                }

                try
                {
                    if (File.Exists("config.cfg"))
                    {
                        string[] configlst = File.ReadAllLines("config.cfg");

                        foreach (var str in configlst)
                        {
                            if (str.Trim().Length > 0)
                            {
                                string[] temp = str.Split('|');

                                //commandAuth auth = new commandAuth();

                                //auth.cmd = temp[0];

                                //auth.filename = temp[1];



                                authList.Add(new commandAuth()
                                {
                                    cmd = temp[0],
                                    filename = temp[1]

                                });

                            }
                        }

                        foreach (var au in authList)
                        {

                            listBox3.Items.Add(au.cmd + "(" + new FileInfo(au.filename).Name + ")");
                        }
                    }

                }
                catch
                {

                }


                QQBotManager.qqBot = new QQBot();

                try
                {
                    List<string> plist = File.ReadAllLines("poem.txt", Encoding.UTF8).ToList();

                    QQBotManager.qqBot.inipoemList(plist);

                }
                catch
                {

                }


                //this.Enabled = false;





                //mProtocol = new QQProtocol.QQClient();

                //qb = new QQBot(Protocol);
                //qb.inipoemList(plist);

                //mMainThread = new Thread(new ThreadStart(QQMainThread));
                //mMainThread.Start();



                //mProtocol.Event += (TCPFReceivePacket sendObj, QQEventArgs eObj) =>
                //{
                //    try
                //    {
                //        if (eObj.EventType == EQQEventType.LoginCode)
                //        {
                //            this.Invoke(new EventHandler(delegate
                //            {
                //                LoginCodeReplyPacket _loginReplyPacket = (LoginCodeReplyPacket)sendObj;
                //                ValidateForm validateForm = new ValidateForm(mProtocol.LoginCode);
                //                DialogResult dr = validateForm.ShowDialog();
                //                if (dr == DialogResult.OK)
                //                {
                //                    //发送验证码
                //                    mProtocol.SendLoginCode(validateForm.InputText, _loginReplyPacket.LoginCodeToken1);
                //                }
                //            }));
                //        }
                //    }
                //    catch (Exception ex)
                //    {
                //        Console.WriteLine("登陆验证码接收异常：" + ex.Message);
                //    }
                //};

                //mProtocol.Event += (TCPFReceivePacket sendObj, QQEventArgs eObj) =>
                //{
                //    try
                //    {
                //        if (eObj.EventType == EQQEventType.LoginSuccess)
                //        {
                //            Console.WriteLine("登录成功");

                //        }
                //    }
                //    catch (Exception ex)
                //    {
                //        Console.WriteLine("登陆成功时的处理异常：" + ex.Message);
                //    }
                //};


                //mProtocol.Event += (TCPFReceivePacket sendObj, QQEventArgs eObj) =>
                //{
                //    if (eObj.EventType == EQQEventType.RetContact)
                //    {
                //        Console.WriteLine(Protocol.ContactInfo.NickName);
                //        Console.WriteLine(Protocol.ContactInfo.Gender);
                //        Console.WriteLine(Protocol.ContactInfo.Age.ToString());
                //    }
                //};


                ////更新好友列表
                //mProtocol.Event += (TCPFReceivePacket sendObj, QQEventArgs eObj) =>
                //{
                //    if (eObj.EventType == EQQEventType.GetFriendList)
                //    {

                //        Console.WriteLine("成功获取好友列表");

                //        foreach (QQFriend fr in mProtocol.FriendList.FriendList)
                //        {
                //            Console.WriteLine(fr.NickName);
                //        }

                //    }
                //};


                //mProtocol.Event += (TCPFReceivePacket sendObj, QQEventArgs eObj) =>
                //{
                //    if (eObj.EventType == EQQEventType.UpdateFriendStatus)
                //    {

                //        Console.WriteLine("成功更新好友状态");
                //    };
                //};
                ////更新好友备注
                //mProtocol.Event += (TCPFReceivePacket sendObj, QQEventArgs eObj) =>
                //{
                //    if (eObj.EventType == EQQEventType.RemarkOp)
                //    {

                //        Console.WriteLine("成功更新好友备注");
                //    }
                //};

                ////激活更新好友列表
                //mProtocol.Event += (TCPFReceivePacket sendObj, QQEventArgs eObj) =>
                //{
                //    if (eObj.EventType == EQQEventType.GetFolder)
                //    {
                //        Console.WriteLine("成功获取好友分组");
                //    }
                //};

                ////激活更新群列表
                //mProtocol.Event += (TCPFReceivePacket sendObj, QQEventArgs eObj) =>
                //{
                //    if (eObj.EventType == EQQEventType.GetGroupFolder)
                //    {

                //        Console.WriteLine("更新群列表");



                //        if (!this.IsDisposed)
                //        {

                //            this.Invoke(new EventHandler(delegate
                //            {
                //                foreach (KeyValuePair<byte, string> _folder in mProtocol.GroupFolderList)
                //                {
                //                    var Text = _folder.Value;
                //                    var FolderIndex = _folder.Key;
                //                    //添加子项
                //                    List<QQMem> _groupList = mProtocol.GroupFriendList.FriendList;
                //                    for (int i = 0; i < _groupList.Count; i++)
                //                    {
                //                        QQMem _tmpGroup = _groupList[i];
                //                        if (_tmpGroup.Type == QQMem.FriendType.GroupType && _tmpGroup.FolderIndex == FolderIndex)
                //                        {


                //                            if (!currentGroupList.Contains(_tmpGroup.Number))
                //                            {
                //                                currentDiscussList.Add(_tmpGroup.Number);

                //                                this.listBox1.Items.Add(new Discuss(_tmpGroup.Number, _tmpGroup.Number.ToString()));
                //                            }


                //                            Console.WriteLine(_tmpGroup.Number);
                //                            //GroupNode gnd = new GroupNode(_node);
                //                            //gnd.Number = _tmpGroup.Number;

                //                            // gnd.SetDoubleClickEvet(GroupItemDC);
                //                            //_node.ItemList.Add(gnd);
                //                        }
                //                    }
                //                    //GroupChatView.FolderList.Add(_node);
                //                }

                //            }));


                //        }

                //        delegateedButton(button13, true);

                //        // GroupChatView.Invalidate();
                //        mProtocol.UpdateGroupList();

                //    }
                //};

                ////激活更新讨论组列表
                //mProtocol.Event += (TCPFReceivePacket sendObj, QQEventArgs eObj) =>
                //{
                //    if (eObj.EventType == EQQEventType.GetDiscussList)
                //    {

                //        Console.WriteLine("成功获取讨论组列表");

                //        LoginCount++;

                //        /*if (LoginCount >= 2)
                //        {

                //            Console.WriteLine("自动重新登录");

                //            AutoReLogin();

                //            return;
                //        }*/


                //        List<QQMem> _discussList = mProtocol.DiscussFriendList.FriendList;

                //        if (!this.IsDisposed)
                //        {
                //            this.Invoke(new EventHandler(delegate
                //            {
                //                for (int i = 0; i < _discussList.Count; i++)
                //                {
                //                    QQMem _tmpDiscuss = _discussList[i];
                //                    if (_tmpDiscuss.Type == QQMem.FriendType.GroupType)
                //                    {

                //                        if (!currentDiscussList.Contains(_tmpDiscuss.Number))
                //                        {
                //                            currentDiscussList.Add(_tmpDiscuss.Number);

                //                            this.listBox1.Items.Add(new Discuss(_tmpDiscuss.Number, _tmpDiscuss.Number.ToString()));
                //                        }


                //                    }
                //                }

                //            }));
                //        }

                //        delegateedButton(button13, true);

                //        mProtocol.UpdateDiscussList();
                //    }
                //};

                ////更新群信息
                //mProtocol.Event += (TCPFReceivePacket sendObj, QQEventArgs eObj) =>
                //{
                //    if (eObj.EventType == EQQEventType.GetGroupInfo)
                //    {
                //        Console.WriteLine("成功获取群信息更新");


                //        FriendGroupOpReplyPacket _gp = (FriendGroupOpReplyPacket)sendObj;
                //        if (!this.IsDisposed)
                //        {
                //            this.Invoke(new EventHandler(delegate
                //            {

                //                for (int i = 0; i < listBox1.Items.Count; i++)
                //                {
                //                    Discuss discuss = (Discuss)listBox1.Items[i];

                //                    if (discuss.DiscussID == _gp.Group.GroupID)
                //                    {
                //                        discuss.DiscussName = _gp.Group.GroupName;

                //                        listBox1.Items[i] = discuss;
                //                        break;
                //                    }
                //                }
                //                listBox1.Invalidate();


                //                /*
                //                foreach (FolderNode fn in TalkChatView.FolderList)
                //                {
                //                    foreach (GroupNode gnode in fn.ItemList)
                //                    {
                //                        if (gnode.Number == _gp.Discuss.DiscussID)
                //                        {
                //                            gnode.DisplayName = _gp.Discuss.DiscussName;
                //                            gnode.HeadImg = null;
                //                        }
                //                    }
                //                }*/
                //            }));
                //        }


                //    }
                //};


                //mProtocol.Event += (TCPFReceivePacket sendObj, QQEventArgs eObj) =>
                //{
                //    if (eObj.EventType == EQQEventType.GetDiscussInfo)
                //    {
                //        Console.WriteLine("成功获取讨论组信息");

                //        FriendGroupOpReplyPacket _gp = (FriendGroupOpReplyPacket)sendObj;
                //        if (!this.IsDisposed)
                //        {
                //            this.Invoke(new EventHandler(delegate
                //            {

                //                for (int i = 0; i < listBox1.Items.Count; i++)
                //                {
                //                    Discuss discuss = (Discuss)listBox1.Items[i];

                //                    if (discuss.DiscussID == _gp.Discuss.DiscussID)
                //                    {
                //                        discuss.DiscussName = _gp.Discuss.DiscussName;

                //                        listBox1.Items[i] = discuss;
                //                        break;
                //                    }
                //                }
                //                listBox1.Invalidate();


                //                /*
                //                foreach (FolderNode fn in TalkChatView.FolderList)
                //                {
                //                    foreach (GroupNode gnode in fn.ItemList)
                //                    {
                //                        if (gnode.Number == _gp.Discuss.DiscussID)
                //                        {
                //                            gnode.DisplayName = _gp.Discuss.DiscussName;
                //                            gnode.HeadImg = null;
                //                        }
                //                    }
                //                }*/
                //            }));
                //        }
                //    }
                //};


                //mProtocol.Event += AllErrDeal;
            }
            catch
            {

            }


        }

        //private void AllErrDeal(TCPFReceivePacket sendObj, QQEventArgs eObj)
        //{
        //    try
        //    {
        //        if (eObj.EventType == EQQEventType.UnknowErr)
        //        {
        //            UnknowErrArgs errArgs = (UnknowErrArgs)eObj;
        //            if (errArgs.UnknowErrType == QQProtocol.Event.ErrType.PasswordErr)
        //            {
        //                MessageBox.Show("密码输入错误!", "错误", MessageBoxButtons.OK, MessageBoxIcon.Error);
        //            }
        //            else if (errArgs.UnknowErrType == QQProtocol.Event.ErrType.Unknow)
        //            {
        //                MessageBox.Show(errArgs.ErrMsg, "错误", MessageBoxButtons.OK, MessageBoxIcon.Error);
        //            }
        //            else if (errArgs.UnknowErrType == QQProtocol.Event.ErrType.NeedActive)
        //            {
        //                // Match _tmpM = Regex.Match(errArgs.ErrMsg, @"<LABEL=""Link_Show_detail"",TITLE=""点此恢复正常使用"",URL=""(?<RuleValue>[^""]*)");
        //                // string _tmpS = _tmpM.Result("${RuleValue}");
        //                MessageBox.Show("您的QQ暂时无法登录,点击确定跳转恢复", "错误", MessageBoxButtons.OK, MessageBoxIcon.Error);
        //                //System.Diagnostics.Process.Start(_tmpS);
        //            }
        //            else
        //            {
        //                MessageBox.Show("未知错误!" + errArgs.ErrMsg, "错误", MessageBoxButtons.OK, MessageBoxIcon.Error);
        //                Close();
        //            }
        //        }
        //    }
        //    catch (Exception ex)
        //    {
        //        Console.WriteLine("未知错误处理异常：" + ex.Message);

        //    }
        //}

        private void Form1_FormClosing(object sender, FormClosingEventArgs e)
        {
            //try
            //{

            //    mMainThread.Abort();
            //}
            //catch
            //{

            //}

            //try
            //{
            //    //javaProcess.Close();

            //    javaProcess.Kill();

            //}
            //catch
            //{

            //}

            Environment.Exit(0);
            //  throw new NotImplementedException();
        }


        public void delegateedButton(Button obj, bool enabled)
        {
            if (obj.InvokeRequired)
            {
                // 当一个控件的InvokeRequired属性值为真时，说明有一个创建它以外的线程想访问它
                Action<bool> actionDelegate = (x) => { obj.Enabled = x; };
                // 或者
                // Action<string> actionDelegate = delegate(string txt) { this.label2.Text = txt; };
                obj.Invoke(actionDelegate, enabled);
            }
            else
            {
                obj.Enabled = enabled;
            }
        }

        public void delegateedListBox(ListBox obj, string str)
        {
            if (obj.InvokeRequired)
            {
                // 当一个控件的InvokeRequired属性值为真时，说明有一个创建它以外的线程想访问它
                Action<string> actionDelegate = (x) => { obj.Items.Add(str); };
                // 或者
                // Action<string> actionDelegate = delegate(string txt) { this.label2.Text = txt; };
                obj.Invoke(actionDelegate, str);
            }
            else
            {
                obj.Items.Add(str);
            }
        }





        //private void UpdateImage()
        //{
        //    try
        //    {



        //        if (pictureBox1.InvokeRequired)
        //        {
        //            // 当一个控件的InvokeRequired属性值为真时，说明有一个创建它以外的线程想访问它
        //            Action<Image> actionDelegate = (x) => { this.pictureBox1.Image = x; };
        //            // 或者
        //            // Action<string> actionDelegate = delegate(string txt) { this.label2.Text = txt; };
        //            this.pictureBox1.Invoke(actionDelegate, Bitmap.FromStream(sc.getQRCode()));
        //        }
        //        else
        //        {
        //            this.pictureBox1.Image = Bitmap.FromStream(sc.getQRCode());
        //        }

        //        string url;

        //        while ((url = sc.verifyQRCode()) == "二维码已失效")
        //        {
        //            if (pictureBox1.InvokeRequired)
        //            {
        //                // 当一个控件的InvokeRequired属性值为真时，说明有一个创建它以外的线程想访问它
        //                Action<Image> actionDelegate = (x) => { this.pictureBox1.Image = x; };
        //                // 或者
        //                // Action<string> actionDelegate = delegate(string txt) { this.label2.Text = txt; };
        //                this.pictureBox1.Invoke(actionDelegate, Bitmap.FromStream(sc.getQRCode()));
        //            }
        //            else
        //            {
        //                this.pictureBox1.Image = Bitmap.FromStream(sc.getQRCode());
        //            }



        //            continue;
        //        }

        //        sc.getPtwebqq(url);
        //        sc.getVfwebqq();

        //        sc.getUinAndPsessionid();

        //        sc.getFriendStatus();


        //        delegateedButton(button1, true);
        //        delegateedButton(button2, true);

        //        delegateedButton(button7, true);

        //        delegateedButton(button13, true);
        //        // listBox1.Items.Add("");

        //        try
        //        {

        //            dlist = sc.getDiscussList();

        //            //StringBuilder sb = new StringBuilder();




        //            foreach (var d in dlist)
        //            {

        //                delegateedListBox(listBox1, d.getName() + "(" + d.getId() + ")");

        //                // listBox1.Items.Add();
        //                //  sb.AppendLine("}");
        //            }

        //        }
        //        catch
        //        {

        //        }
        //        // sb.Clear();

        //        MessageBox.Show("登录成功");




        //    }
        //    catch
        //    {
        //        delegateedButton(button1, true);
        //    }


        //}

        private bool ValidateInput()
        {
            string _strIp = textBox8.Text;
            string _strPort = textBox9.Text;
            string _strToken = textBox10.Text;

            if (string.IsNullOrEmpty(_strIp) || string.IsNullOrEmpty(_strPort) || string.IsNullOrEmpty(_strToken)) {
                return false;
            }

            return true;
        }

        //private Thread mMainThread;

        public void QQMainThread()
        {
            //Protocol.Run();
        }

        //QQProtocol.QQUser _user;

        private string protocol = "NT";

        private Protocols login_Protocol = Protocols.Linux;

        private QQLoginType login_Type = QQLoginType.QrCode;

        //BotContext bot;



        private void InitList()
        {
            comboBox1.Items.Add(new ProtocolBoxItem() { Name = "QQNT", Protocol = "NT" });
            comboBox1.DisplayMember = "Name";
            comboBox1.ValueMember = "Protocol";
            comboBox1.SelectedIndex = 0;
            comboBox1.SelectedIndexChanged += ComboBox1_SelectedIndexChanged;


            comboBox3.Items.Add(new LoginProtocolBoxItem() { Name = "Linux", Protocol = Protocols.Linux });
            comboBox3.Items.Add(new LoginProtocolBoxItem() { Name = "Windows", Protocol = Protocols.Windows });
            comboBox3.Items.Add(new LoginProtocolBoxItem() { Name = "MacOs", Protocol = Protocols.MacOs });

            comboBox3.DisplayMember = "Name";
            comboBox3.ValueMember = "Protocol";
            comboBox3.SelectedIndex = 0;
            comboBox3.SelectedIndexChanged += comboBox3_SelectedIndexChanged;


            comboBox4.Items.Add(new LoginType() { Name = "扫码登录", Type = QQLoginType.QrCode });
            comboBox4.Items.Add(new LoginType() { Name = "用户名密码", Type = QQLoginType.Password });



            comboBox4.DisplayMember = "Name";
            comboBox4.ValueMember = "Type";
            comboBox4.SelectedIndex = 0;
            comboBox4.SelectedIndexChanged += comboBox4_SelectedIndexChanged;

        }

        private void ComboBox1_SelectedIndexChanged(object sender, EventArgs e)
        {
            this.protocol = ((ProtocolBoxItem)comboBox1.Items[comboBox1.SelectedIndex]).Protocol;

            comboBox2.Items.Clear();

            //if (comboBox1.SelectedIndex != 0)
            //{
            //    comboBox2.Items.AddRange(QQProtocol.Utils.ServerSelector.GetServerList(this.protocol).ToArray());
            //    comboBox2.SelectedIndex = 0;
            //}
            //else
            //{
            //    comboBox2.SelectedIndex = -1;
            //    comboBox2.Text = "";
            //}
        }

        public static BotDeviceInfo GetDeviceInfo()
        {
            if (File.Exists("DeviceInfo.json"))
            {
                var info = JsonSerializer.Deserialize<BotDeviceInfo>(File.ReadAllText("DeviceInfo.json"));
                if (info != null) return info;

                info = BotDeviceInfo.GenerateInfo();
                File.WriteAllText("DeviceInfo.json", JsonSerializer.Serialize(info));
                return info;
            }

            var deviceInfo = BotDeviceInfo.GenerateInfo();
            File.WriteAllText("DeviceInfo.json", JsonSerializer.Serialize(deviceInfo));
            return deviceInfo;
        }

        public static void SaveKeystore(BotKeystore keystore) =>
            File.WriteAllText("Keystore.json", JsonSerializer.Serialize(keystore));

        public static BotKeystore? LoadKeystore()
        {
            try
            {
                var text = File.ReadAllText("Keystore.json");
                return JsonSerializer.Deserialize<BotKeystore>(text, new JsonSerializerOptions()
                {
                    ReferenceHandler = ReferenceHandler.Preserve
                });
            }
            catch
            {
                return null;
            }
        }

        QRCodeForm qrcodeForm;

        //[Obsolete]
        private async void button1_Click(object sender, EventArgs e)
        {

            if (ValidateInput())
            {
                string _strIp = textBox8.Text.Trim();
                ushort _ushortPort = Convert.ToUInt16(textBox9.Text);
                string _strToken = textBox10.Text.Trim();



                try
                {


                    Account account = new Account() { IP = _strIp, Port = _ushortPort, Token = _strToken };

                    File.WriteAllText("account.json", Newtonsoft.Json.JsonConvert.SerializeObject(account));


                }
                catch
                {

                }


                //_user = new QQProtocol.QQUser(_qqNum, _strPassword, this.protocol, comboBox2.Text);
                //Protocol.Login(_user);

                //string result = HttpRequestUtil.POST("[REDACTED]", Newtonsoft.Json.JsonConvert.SerializeObject(new Entity.CommandSend() { AuthKey = "[REDACTED]" , Name = "login", Args = new List<string>() { _strAccount, _strPassword } }), "application/json");

                //Console.WriteLine(result);

                //javaProcess.StandardInput.WriteLine(string.Format("/login {0} {1}", _qqNum, _strPassword));



                this.button1.Enabled = false;
                this.button7.Enabled = false;




                //BotConfiguration.MiraiProtocol protocol = BotConfiguration.MiraiProtocol.ANDROID_PHONE;
                //String json = "";
                //JsonObject jsonObject = new JsonObject(new java.util.HashMap());


                //BotProtocolKt.applyProtocolInfo(BotConfiguration.MiraiProtocol.ANDROID_PHONE, jsonObject);

                //QSignService.Factory.init(new java.io.File("txlib/8.9.73"));
                //// 加载签名服务所需协议信息，如果你的协议信息存在非 以上的工作目录 中的文件夹，请将参数 null 改为协议信息所在目录
                //// 该方法将会扫描目录下以协议信息命名的文件进行加载，如 android_phone.json
                //// 如果你想单独加载协议信息文件，详见 loadProtocolExample() 中的例子
                //QSignService.Factory.loadProtocols(null);

                //// 注册签名服务
                //QSignService.Factory.register();

                //// 获取最新版本协议
                //FixProtocolVersion.load(BotConfiguration.MiraiProtocol.ANDROID_PAD);
                //// 获取 8.9.63 版本协议
                //FixProtocolVersion.load(BotConfiguration.MiraiProtocol.ANDROID_PHONE);

                //KFCFactory.install();

                try
                {


                    //var deviceInfo = GetDeviceInfo();
                    //var keyStore = LoadKeystore();




                    //if (keyStore == null)
                    //{
                    //    if (login_Type == QQLoginType.QrCode)
                    //    {
                    //        keyStore = new BotKeystore();
                    //    }
                    //    else
                    //    {

                    //        MessageBox.Show("第一次登录需使用扫码登录");
                    //        this.button1.Enabled = true;
                    //        this.button7.Enabled = true;
                    //        return;
                    //    }

                    //}


                    //BotConfiguration botConfiguration = new BotConfiguration();

                    //// botConfiguration.setNetworkLoggerSupplier(new NetworkLogSupplier());

                    //botConfiguration.setLoginSolver(new CustomLoginSolver());

                    ////botConfiguration.setLoginSolver((LoginSolver)net.mamoe.mirai.selenium.SeleniumLoginSolver.getInstance());

                    //Console.WriteLine(String.Format("当前登录协议：{0}", this.login_Protocol));

                    //botConfiguration.setProtocol(this.login_Protocol);



                    ////botConfiguration.disableAccountSecretes();

                    //if (!Directory.Exists("cache"))
                    //{
                    //    Directory.CreateDirectory("cache");
                    //}

                    //if (File.Exists("cache/device.json"))
                    //{
                    //    botConfiguration.loadDeviceInfoJson(File.ReadAllText("cache/device.json"));
                    //}
                    //else
                    //{
                    //    botConfiguration.randomDeviceInfo();
                    //    botConfiguration.fileBasedDeviceInfo("cache/device.json");
                    //}








                    // botConfiguration.loadDeviceInfoJson(SmartQQTest.Properties.Resources.deviceinfo);

                    //net.mamoe.mirai.BotFactory.INSTANCE.newBot(_qqNum, _strPassword, botConfiguration);

                    //Bot bot = net.mamoe.mirai.Mirai.getInstance().getBotFactory().newBot(_qqNum, this.login_Type == QQLoginType.QrCode ? BotAuthorization.byQRCode() : BotAuthorization.byPassword(_strPassword), botConfiguration);

                    // Bot bot = net.mamoe.mirai.Mirai.getInstance().getBotFactory().newBot(_qqNum, BotAuthorization.byQRCode(), botConfiguration);

                    //MethodInfo[] methodInfos = bot.GetType().GetMethods();


                    //foreach (MethodInfo methodInfo in methodInfos)
                    //{

                    //    if (methodInfo.Name == "login")
                    //    {
                    //        if (methodInfo.GetParameters().Length == 0 && methodInfo.ReturnType == typeof(void))
                    //        {
                    //            methodInfo.Invoke(bot, new object[] { });
                    //            break;


                    //        }
                    //    }

                    //}




                    //SubscribeMessagesKt.subscribeMessages(bot.getEventChannel(), bot.getCoroutineContext(), net.mamoe.mirai.@event.ConcurrencyKind.CONCURRENT, EventPriority.HIGH, new MessageSubscriber());



                    //bot.login();



                    //bot.login(new KotlinContinuation(botConfiguration.getParentCoroutineContext()));

                    //bot.login();



                    //SubscribeMessagesKt.subscribeMessages(bot.getEventChannel(), bot.getCoroutineContext(), net.mamoe.mirai.@event.ConcurrencyKind.CONCURRENT, new MessageSubscriber());

                    //var bot = BotFactory.Create(new BotConfig
                    //{
                    //    UseIPv6Network = false,
                    //    GetOptimumServer = true,
                    //    AutoReconnect = true,
                    //    Protocol = Protocols.Linux
                    //}, deviceInfo, keyStore);

                    //bot.Invoker.OnBotLogEvent += (context, @event) =>
                    //{
                    //    // Utility.Console.ChangeColorByTitle(@event.Level);
                    //    Console.WriteLine(@event.ToString());
                    //};

                    //bot.Invoker.OnBotOnlineEvent += (context, @event) =>
                    //{
                    //    Console.WriteLine(@event.ToString());
                    //    SaveKeystore(bot.UpdateKeystore());
                    //};

                    //bot.Invoker.OnBotCaptchaEvent += (_, @event) =>
                    //{
                    //    Console.WriteLine(@event.ToString());
                    //    var captcha = Console.ReadLine();
                    //    var randStr = Console.ReadLine();
                    //    if (captcha != null && randStr != null) bot.SubmitCaptcha(captcha, randStr);
                    //};


                    //bot.Invoker.OnGroupMessageReceived += Invoker_OnGroupMessageReceived;


                    //if (login_Type == QQLoginType.QrCode)
                    //{
                    //    var qrCode = await bot.FetchQrCode();
                    //    if (qrCode != null)
                    //    {
                    //        //await File.WriteAllBytesAsync("qr.png", qrCode.Value.QrCode);

                    //        qrcodeForm = new QRCodeForm();
                    //        qrcodeForm.ShowQrCode(qrCode.Value.QrCode);

                    //        await bot.LoginByQrCode();

                    //        qrcodeForm.Close();
                    //    }

                    //}
                    //else
                    //{
                    //    bool result = await bot.LoginByPassword();

                    //    if (!result)
                    //    {
                    //        MessageBox.Show("登录失败，请尝试扫码登录");
                    //        this.button1.Enabled = true;
                    //        this.button7.Enabled = true;
                    //        return;
                    //    }
                    //}




                    //List<BotGroup> contactlist = await bot.FetchGroups();



                    //if (!this.IsDisposed)
                    //{

                    //    this.Invoke(new System.EventHandler(delegate
                    //    {
                    //        foreach (BotGroup group in contactlist)
                    //        {
                    //            this.listBox1.Items.Add(new Discuss(group.GroupUin, group.GroupName));

                    //        }

                    //    }));


                    //}

                    Log.LogConfiguration.EnableConsoleOutput().SetLogLevel(LogLevel.Debug);

                    ISoraService service = SoraServiceFactory.CreateService(new ClientConfig
                    {
                        EnableSocketMessage = false,
                        ThrowCommandException = false,
                        SendCommandErrMsg = false,
                        Host = _strIp,
                        Port = _ushortPort,
                        AccessToken = _strToken
                    });

                    //连接事件
                    service.ConnManager.OnOpenConnectionAsync += (connectionId, eventArgs) =>
                    {
                        Log.Debug("Sora_Test|OnOpenConnectionAsync", $"connectionId = {connectionId} type = {eventArgs.Role}");
                        return ValueTask.CompletedTask;
                    };
                    //连接关闭事件
                    service.ConnManager.OnCloseConnectionAsync += (connectionId, eventArgs) =>
                    {
                        Log.Debug("Sora_Test|OnCloseConnectionAsync",
                                  $"uid = {eventArgs.SelfId} connectionId = {connectionId} type = {eventArgs.Role}");
                        return ValueTask.CompletedTask;
                    };
                    //连接成功元事件
                    service.Event.OnClientConnect += (_, eventArgs) =>
                    {
                        Log.Debug("Sora_Test|OnClientConnect", $"uid = {eventArgs.LoginUid}");
                        return ValueTask.CompletedTask;
                    };

                    //群聊消息事件
                    service.Event.OnGroupMessage += async (_, eventArgs) => {

                        QQBotManager.qqBot.GroupMessageHandler(eventArgs);
                        // await eventArgs.Reply("?"); 

                    };

                    await service.StartService();

                    var result =  await service.GetApi(service.ServiceId).GetGroupList();

                    if (!this.IsDisposed)
                    {

                        this.Invoke(new System.EventHandler(delegate
                        {
                            foreach (GroupInfo group in result.groupList)
                            {
                                this.listBox1.Items.Add(new Discuss(group.GroupId, group.GroupName));
                            }

                        }));

                    }

                }
                //catch (net.mamoe.mirai.network.WrongPasswordException ex)
                //{
                //    MessageBox.Show(ex.getMessage());

                //    this.button1.Enabled = true;
                //    this.button7.Enabled = true;
                //}
                catch (Exception ex)
                {
                    if (!string.IsNullOrEmpty(ex.Message))
                    {
                        MessageBox.Show(ex.Message);
                    }
                    else
                    {
                        MessageBox.Show("未知异常");
                    }

                    this.button1.Enabled = true;
                    this.button7.Enabled = true;
                }








                this.button13.Enabled = true;

                //delegateedButton(button13, true);


            }

            //Thread thread1 = new Thread(UpdateImage);
            //thread1.Start();

        }

        //private void Invoker_OnGroupMessageReceived(BotContext context, Lagrange.Core.Event.EventArg.GroupMessageEvent e)
        //{
        //    //throw new NotImplementedException();

        //    QQBotManager.qqBot.GroupMessageHandler(context, e);
        //}

        private void AutoReLogin()
        {
            //Protocol.LoginOut();
            //Protocol.Login(_user);

            //LoginCount = 0;
        }


        private void button2_Click(object sender, EventArgs e)
        {
            //List<Group> glist = sc.getGroupList();

            //StringBuilder sb = new StringBuilder();

            //foreach (var g in glist)
            //{
            //    sb.AppendLine("{");
            //    sb.AppendLine("gid=" + g.getId());
            //    sb.AppendLine("name=" + g.getName());
            //    sb.AppendLine("flag=" + g.getFlag());
            //    sb.AppendLine("code=" + g.getCode());
            //    sb.AppendLine("}");
            //}

            //textBox1.Text = sb.ToString();

            //sb.Clear();
        }

        private void button3_Click(object sender, EventArgs e)
        {

            List<string> gidList = new List<string>();


            // gidList.Add(textBox2.Text);

            /*  gidList.Add("[REDACTED]");

              gidList.Add("[REDACTED]");

              gidList.Add("[REDACTED]");

              gidList.Add("[REDACTED]");

              gidList.Add("[REDACTED]");

              */


            QQBotManager.qqBot.discussTracer = traceDiscussList;

            QQBotManager.qqBot.authList = authList;

            if (textBox6.Text.Trim().Length > 0)
            {
                try
                {
                    QQBotManager.qqBot.cooldownTime = int.Parse(textBox6.Text);
                }
                catch
                {
                    MessageBox.Show("请输入数字");
                }
            }
            else
            {
                MessageBox.Show("请填写请求冷却");
            }

            try
            {
                List<string> config = new List<string>();

                foreach (var auth in authList)
                {
                    config.Add(auth.cmd + "|" + auth.filename);
                }
                File.WriteAllLines("config.cfg", config);
            }
            catch
            {

            }


            //sc.discussMessageEvent += qb.DiscussMessageHandler;

            //Thread th1 = new Thread(sc.pollMessage);

            //th1.Start();

            /* Thread th1 = new Thread(new ParameterizedThreadStart(sc.pollMessage));

             th1.Start(gidList);*/

            //QQBotManager.qqBot.Init();

            this.button3.Enabled = false;

            /* Thread th2 = new Thread(sc.pollMessage);

             th2.Start();

             Thread th3 = new Thread(sc.pollMessage);

             th3.Start();*/
            //sc.pollMessage();
        }

        private void button4_Click(object sender, EventArgs e)
        {
            // sc.sendMessageToGroup(long.Parse(textBox2.Text),"测试空格 测试空格");

            // sc.sendMessageToDiscuss(long.Parse(textBox2.Text), "测试空格 测试空格","FF0000");
        }

        private void button5_Click(object sender, EventArgs e)
        {

            //Console.WriteLine(qb.teachMode("测试的一句话", "[REDACTED]"));
            //   Console.WriteLine(qb.ChatBotPost("聊点啥"));
        }

        private void button6_Click(object sender, EventArgs e)
        {
            //QQBot qb = new QQBot();

            //qb.GetAuth(@"[REDACTED]","");
        }

        private void button7_Click(object sender, EventArgs e)
        {

            //dlist.Clear();

            //listBox1.Items.Clear();

            //traceDiscussList.Clear();

            //listBox2.Items.Clear();

            //try
            //{

            //    dlist = sc.getDiscussList();

            //    //StringBuilder sb = new StringBuilder();




            //    foreach (var d in dlist)
            //    {

            //        listBox1.Items.Add(d.getName() + "(" + d.getId() + ")");

            //        // listBox1.Items.Add();
            //        //  sb.AppendLine("}");
            //    }

            //}
            //catch
            //{

            //}




            /* List<Discuss> dlist = sc.getDiscussList();

             StringBuilder sb = new StringBuilder();

             foreach (var d in dlist)
             {
                 sb.AppendLine("{");
                 sb.AppendLine("did=" + d.getId());
                 sb.AppendLine("name=" + d.getName());
                 sb.AppendLine("}");
             }

             textBox1.Text = sb.ToString();

             sb.Clear();*/
        }

        List<Discuss> traceDiscussList = new List<Discuss>();

        private void button8_Click(object sender, EventArgs e)
        {
            if (listBox1.SelectedIndex > -1)
            {

                listBox2.Items.Add(listBox1.Items[listBox1.SelectedIndex]);

                traceDiscussList.Add((Discuss)listBox1.Items[listBox1.SelectedIndex]);

                listBox1.Items.RemoveAt(listBox1.SelectedIndex);

            }

        }

        private void button9_Click(object sender, EventArgs e)
        {
            FileDialog fd = new OpenFileDialog();

            fd.Filter = "WinAuth验证器文件(*.xml)|*.xml";

            if (fd.ShowDialog() == DialogResult.OK)
            {
                textBox4.Text = fd.FileName;
            }
        }


        List<commandAuth> authList = new List<commandAuth>();

        private void button10_Click(object sender, EventArgs e)
        {
            if (textBox4.Text.Trim().Length <= 0)
            {
                MessageBox.Show("请选择要回复的验证器");
                return;
            }
            if (textBox5.Text.Trim().Length <= 0)
            {
                MessageBox.Show("请设定提取指令");
                return;
            }

            listBox3.Items.Add(textBox5.Text + "(" + new FileInfo(textBox4.Text).Name + ")");


            authList.Add(new commandAuth()
            {
                cmd = textBox5.Text,
                filename = textBox4.Text

            });

        }

        private void button11_Click(object sender, EventArgs e)
        {
            if (listBox3.SelectedIndex > -1)
            {

                authList.RemoveAt(listBox3.SelectedIndex);

                listBox3.Items.RemoveAt(listBox3.SelectedIndex);

            }

        }

        private void button12_Click(object sender, EventArgs e)
        {
            if (listBox2.SelectedIndex > -1)
            {

                listBox1.Items.Add(listBox2.Items[listBox2.SelectedIndex]);


                traceDiscussList.RemoveAt(listBox2.SelectedIndex);



                listBox2.Items.RemoveAt(listBox2.SelectedIndex);

            }
        }

        private void button13_Click(object sender, EventArgs e)
        {
            QQBotManager.qqBot.discussTracer = traceDiscussList;

            QQBotManager.qqBot.authList = authList;

            if (textBox6.Text.Trim().Length > 0)
            {
                try
                {
                    QQBotManager.qqBot.cooldownTime = int.Parse(textBox6.Text);
                }
                catch
                {
                    MessageBox.Show("请输入数字");
                }
            }
            else
            {
                MessageBox.Show("请填写请求冷却");
            }

            try
            {
                List<string> config = new List<string>();

                foreach (var auth in authList)
                {
                    config.Add(auth.cmd + "|" + auth.filename);
                }
                File.WriteAllLines("config.cfg", config);
            }
            catch
            {

            }


        }

        private void button14_Click(object sender, EventArgs e)
        {
        }

        public class ProtocolBoxItem
        {
            public string Name { get; set; }

            public string Protocol { get; set; }

        }

        public class LoginProtocolBoxItem
        {
            public string Name { get; set; }

            public Protocols Protocol { get; set; }

        }

        public class LoginType
        {
            public string Name { get; set; }

            public QQLoginType Type { get; set; }

        }

        public enum QQLoginType
        {
            Password = 1,
            QrCode = 2
        }


        private void button14_Click_1(object sender, EventArgs e)
        {
            string url = textBox7.Text;

            //Selenium selenium = new Selenium(url);

            //if (selenium.ShowDialog() == DialogResult.OK)
            //{

            //    string ticket = selenium.Ticket;

            //    Console.WriteLine(ticket);
            //}
        }

        private void comboBox3_SelectedIndexChanged(object sender, EventArgs e)
        {
            this.login_Protocol = ((LoginProtocolBoxItem)comboBox3.Items[comboBox3.SelectedIndex]).Protocol;
        }

        private void comboBox4_SelectedIndexChanged(object sender, EventArgs e)
        {
            this.login_Type = ((LoginType)comboBox4.Items[comboBox4.SelectedIndex]).Type;
        }

    }
}
