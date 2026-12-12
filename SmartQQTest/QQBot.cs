using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using System.Threading.Tasks;
using Newtonsoft.Json.Linq;
using Newtonsoft.Json;
using System.Web;
using System.Net;
using System.IO;
using System.Xml;
using System.Threading;
using WinAuth;
//using QQProtocol.Packet;
//using QQProtocol.Event;
//using QQProtocol.Msg;
//using QQProtocol.Model;
//using net.mamoe.mirai.message;
//using net.mamoe.mirai.@event.events;

namespace SmartQQTest
{
    //public struct GroupMessageResp
    //{
    //    public GroupMessage gm;

    //    public List<string> gidList;

    //    public SmartQQClient sc;

    //}


    //public struct DiscussMessageResp
    //{
    //    public DiscussMessage dm;

    //    public SmartQQClient sc;


    //}


    public class commandAuth
    {
        public string cmd { get; set; }

        public string filename { get; set; }


    }


    public class QQBot

    {
        public static string cookies = "";


        public List<Discuss> discussTracer = new List<Discuss>();

        public List<commandAuth> authList = new List<commandAuth>();

        public int cooldownTime = 30;

        public List<string> poemList = new List<string>();


        //QQProtocol.QQClient mProtocol;

        public QQBot()
        {
            //tulingLogin("[REDACTED]","[REDACTED]");

        }

        //public QQBot(QQProtocol.QQClient mProtocol)
        //{

        //    this.mProtocol = mProtocol;


        //    //  tulingLogin("[REDACTED]","[REDACTED]");

        //}

        //public void Init()
        //{
        //    mProtocol.Event += (TCPFReceivePacket sendObj, QQEventArgs eObj) =>
        //    {
        //        try
        //        {
        //            if (eObj.EventType == EQQEventType.ReceiveIM)
        //            {

        //                if (sendObj is FriendIMReceivePacket)
        //                {

        //                    FriendIMReceivePacket _friendIMReceivePacket = (FriendIMReceivePacket)sendObj;
        //                    switch (_friendIMReceivePacket.IMType)
        //                    {
        //                        case QQProtocol.Utils.ERecvIMType.Cluster_Temp_IM:
        //                            {
        //                                ReceiveIMArgs _imargs = (ReceiveIMArgs)eObj;
        //                                //Console.WriteLine(_imargs.Msg.ToString());
        //                            }
        //                            break;

        //                        case QQProtocol.Utils.ERecvIMType.Friend_IM:
        //                        default:
        //                            {
        //                                ReceiveIMArgs _imargs = (ReceiveIMArgs)eObj;
        //                                if (_imargs != null)
        //                                {
        //                                    //Console.WriteLine(_imargs.Msg.ToString());
        //                                }
        //                            }

        //                            break;
        //                    }



        //                }
        //                else if (sendObj is IMReceivePacket)
        //                {
        //                    IMReceivePacket _groupReceivePacket = (IMReceivePacket)sendObj;

        //                    switch (_groupReceivePacket.IMType)
        //                    {
        //                        case QQProtocol.Utils.ERecvIMType.Cluster_RejectJoin:
        //                            {

        //                                //拒绝时处理
        //                            }
        //                            break;
        //                        case QQProtocol.Utils.ERecvIMType.Cluster_Join:
        //                            {

        //                                //同意时处理
        //                            }
        //                            break;
        //                        case QQProtocol.Utils.ERecvIMType.Cluster_IM:
        //                            {
        //                                ReceiveIMArgs _imargs = (ReceiveIMArgs)eObj;
        //                                if (_imargs != null)
        //                                {
        //                                    Console.WriteLine(_imargs.Msg.ToString());
        //                                    GroupMessageHandler(_imargs);
        //                                }

        //                            }
        //                            break;

        //                        case QQProtocol.Utils.ERecvIMType.Discuss_IM:
        //                            {
        //                                ReceiveIMArgs _imargs = (ReceiveIMArgs)eObj;
        //                                if (_imargs != null)
        //                                {
        //                                    Console.WriteLine(_imargs.Msg.ToString());

        //                                    DiscussMessageHandler(_imargs);
        //                                }
        //                            }
        //                            break;

        //                        default:
        //                            {
        //                                ReceiveIMArgs _imargs = (ReceiveIMArgs)eObj;
        //                                Console.WriteLine(_imargs.Msg.ToString());
        //                            }

        //                            break;
        //                    }


        //                }
        //            }
        //        }
        //        catch (Exception ex)
        //        {
        //            Console.WriteLine("接收消息时处理异常：" + ex.Message);
        //        }
        //    };

        //}


        public void inipoemList(List<string> plist)
        {
            this.poemList = plist;
        }


        //static FileStream fs = new FileStream("AuthSend.log",FileMode.Append);

        // StreamWriter sw = new StreamWriter(fs);

        public List<long> gidList = new List<long>();


        static object paddingLock = new object();


        public async void GroupMessageHandler(Sora.EventArgs.SoraEvent.GroupMessageEventArgs groupMessageEvent)
        {

            //DiscussMessageResp dmr = (DiscussMessageResp)obj;



            Random rd = new Random(DateTime.UtcNow.Ticks.GetHashCode());

            //  string extentStr = " | 无视后面内容"+ " by 来自霜冻公爵的测试机器人".GetHashCode()+"_"+DateTime.Now.Ticks +"_"+DateTime.Now.Ticks.GetHashCode();



            string extentStr = "";

            if (poemList.Count > 0)
            {
                extentStr += (" | " + poemList[rd.Next(0, poemList.Count - 1)]) + " ";
            }

            //for (int i=0;i<discussTracer.Count;i++)
            //{


            string msgContent = groupMessageEvent.Message.GetText();

            Console.WriteLine(msgContent);

            var discuss = discussTracer.Where(c => c.DiscussID == groupMessageEvent.SourceGroup.Id).FirstOrDefault();

            if (discuss != null)
            {

                var auth = authList.Where(c => c.cmd.Trim() == msgContent).FirstOrDefault();


                if (auth != null)
                {


                    long difftime = (long)(DateTime.Now - discuss.LastTimeReq).TotalSeconds;

                    if (difftime >= cooldownTime)
                    {
                        String AuthCode = GetAuth(auth.filename, "");

                        string sendmsg = AuthCode + extentStr;



                        //SendMsg(receiveIMArgs.Msg.Session, sendmsg);


                        //groupMessageEvent.getGroup().sendMessage(sendmsg);

                        //var friendChain = MessageBuilder.Group(e.Chain.GroupUin.Value).Text(sendmsg).Mention(e.Chain.FriendUin);

                        //await context.SendMessage(friendChain.Build());


                        Sora.Entities.MessageBody messageBody = new Sora.Entities.MessageBody();

                        messageBody.AddText(sendmsg);
                        messageBody.Add(groupMessageEvent.Sender.At());

                        try
                        {
                            if (groupMessageEvent.SoraApi != null)
                            {
                                await groupMessageEvent.Reply(messageBody);
                            }
                        }
                        catch
                        {

                        }


                        discuss.LastTimeReq = DateTime.Now;

                        try
                        {
                            using (StreamWriter sw = new StreamWriter(new FileStream("AuthSend.log", FileMode.Append)))
                            {


                                sw.WriteLine("Team:" + discuss.DiscussName + " | Time:" + DateTime.Now + " | User:" + groupMessageEvent.Sender.Id + " | GetAuthCode:" + AuthCode);



                            }

                        }
                        catch
                        {

                        }

                    }
                    else
                    {
                        Random rm = new Random();

                        int r = rm.Next(2);

                        string sendmsg = "";

                        if (r == 0)
                        {


                            sendmsg = "这个技能还没有准备好" + extentStr;
                        }
                        else
                        {

                            sendmsg = "你还不能这么做" + extentStr;

                        }



                        // sendQQMessage(discuss.getName(), sendmsg);


                        // SendMsg(receiveIMArgs.Msg.Session, sendmsg);

                        //groupMessageEvent.getGroup().sendMessage(sendmsg);

                        //var friendChain = MessageBuilder.Group(e.Chain.GroupUin.Value).Text(sendmsg).Mention(e.Chain.FriendUin);

                        //await context.SendMessage(friendChain.Build());

                        Sora.Entities.MessageBody messageBody = new Sora.Entities.MessageBody();

                        messageBody.AddText(sendmsg);
                        messageBody.Add(groupMessageEvent.Sender.At());

                        await groupMessageEvent.Reply(messageBody);

                        try
                        {
                            using (StreamWriter sw = new StreamWriter(new FileStream("AuthSend.log", FileMode.Append)))
                            {

                                sw.WriteLine("Team:" + discuss.DiscussName + " | Time:" + DateTime.Now + " | User:" + groupMessageEvent.Sender.Id + " | Request In Cooldown Time");

                            }
                        }
                        catch
                        {

                        }

                    }



                }


            }




        }


        //public void DiscussMessageHandler(ReceiveIMArgs receiveIMArgs)
        //{
        //    //DiscussMessageResp dmr = (DiscussMessageResp)obj;



        //    Random rd = new Random(DateTime.UtcNow.Ticks.GetHashCode());

        //    //  string extentStr = " | 无视后面内容"+ " by 来自霜冻公爵的测试机器人".GetHashCode()+"_"+DateTime.Now.Ticks +"_"+DateTime.Now.Ticks.GetHashCode();



        //    string extentStr = "";

        //    if (poemList.Count > 0)
        //    {
        //        extentStr += (" | " + poemList[rd.Next(0, poemList.Count - 1)]);
        //    }

        //    //for (int i=0;i<discussTracer.Count;i++)
        //    //{

        //    var discuss = discussTracer.Where(c => c.DiscussID == receiveIMArgs.SenderUin).FirstOrDefault();

        //    if (discuss != null)
        //    {

        //        var auth = authList.Where(c => c.cmd.Trim() == receiveIMArgs.Msg.ToString().Trim()).FirstOrDefault();


        //        if (auth != null)
        //        {


        //            long difftime = (long)(receiveIMArgs.Msg.CreateTime - discuss.LastTimeReq).TotalSeconds;

        //            if (difftime >= cooldownTime)
        //            {
        //                String AuthCode = GetAuth(auth.filename, "");

        //                string sendmsg = AuthCode + extentStr;



        //                SendMsg(receiveIMArgs.Msg.Session, sendmsg);

        //                discuss.LastTimeReq = DateTime.Now;

        //                try
        //                {
        //                    using (StreamWriter sw = new StreamWriter(new FileStream("AuthSend.log", FileMode.Append)))
        //                    {


        //                        sw.WriteLine("Team:" + discuss.DiscussName + " | Time:" + DateTime.Now + " | User:" + receiveIMArgs.Msg.From + " | GetAuthCode:" + AuthCode);



        //                    }

        //                }
        //                catch
        //                {

        //                }

        //            }
        //            else
        //            {
        //                Random rm = new Random();

        //                int r = rm.Next(2);

        //                string sendmsg = "";

        //                if (r == 0)
        //                {


        //                    sendmsg = "这个技能还没有准备好" + extentStr;
        //                }
        //                else
        //                {

        //                    sendmsg = "你还不能这么做" + extentStr;

        //                }



        //                // sendQQMessage(discuss.getName(), sendmsg);


        //                SendMsg(receiveIMArgs.Msg.Session, sendmsg);

        //                try
        //                {
        //                    using (StreamWriter sw = new StreamWriter(new FileStream("AuthSend.log", FileMode.Append)))
        //                    {

        //                        sw.WriteLine("Team:" + discuss.DiscussName + " | Time:" + DateTime.Now + " | User:" + receiveIMArgs.Msg.From + " | Request In Cooldown Time");

        //                    }
        //                }
        //                catch
        //                {

        //                }

        //            }



        //        }


        //    }



        //    //}

        //}



        //private void SendMsg(QQSession session, string msg)
        //{
        //    QQColor _color = new QQColor(0, 255, 0, 0);
        //    byte _size = (byte)14;
        //    ushort _encoding = QQProtocol.Utils.Utility.CharsetToNum();
        //    QQFontStyle _fontStyle = new QQFontStyle(_color, _size, true, false,
        //        false, _encoding, "微软雅黑");

        //    QQMessage mess = session.NewQQMessage();
        //    mess.InstacneFrom(msg, null);
        //    session.SendIM(mess, _fontStyle);
        //    session.SignAllRead();
        //}


        private DateTime GetTime(long timeStamp)
        {
            DateTime dtStart = TimeZone.CurrentTimeZone.ToLocalTime(new DateTime(1970, 1, 1));
            long lTime = timeStamp * 10000000;
            TimeSpan toNow = new TimeSpan(lTime); return dtStart.Add(toNow);
        }

        public static string[] SplitByLen(string str, int separatorCharNum)
        {
            if (string.IsNullOrEmpty(str) || str.Length <= separatorCharNum)
            {
                return new string[] { str };
            }
            string tempStr = str;
            List<string> strList = new List<string>();
            int iMax = Convert.ToInt32(Math.Ceiling(str.Length / (separatorCharNum * 1.0)));//获取循环次数  
            for (int i = 1; i <= iMax; i++)
            {
                string currMsg = tempStr.Substring(0, tempStr.Length > separatorCharNum ? separatorCharNum : tempStr.Length);
                strList.Add(currMsg);
                if (tempStr.Length > separatorCharNum)
                {
                    tempStr = tempStr.Substring(separatorCharNum, tempStr.Length - separatorCharNum);
                }
            }
            return strList.ToArray();
        }




        public string GetAuth(string configFile, string password)
        {

            List<WinAuthAuthenticator> authList = importAuthenticator(configFile);

            Console.WriteLine(authList.Count);

            foreach (var auth in authList)
            {
                return (auth.CurrentCode);
            }

            return "";


        }

        private List<WinAuthAuthenticator> importAuthenticator(string authenticatorFile)
        {
            // call legacy import for v2 xml files
            if (string.Compare(Path.GetExtension(authenticatorFile), ".xml", true) == 0)
            {

                return importAuthenticatorFromV2(authenticatorFile);
            }

            List<WinAuthAuthenticator> authenticators = null;
            bool retry;
            do
            {
                retry = false;
                try
                {
                    authenticators = WinAuthHelper.ImportAuthenticators(authenticatorFile);
                }
                catch (ImportException ex)
                {
                    //  if (ErrorDialog(this, ex.Message, ex.InnerException, MessageBoxButtons.RetryCancel) == System.Windows.Forms.DialogResult.Cancel)
                    // {
                    //      return;
                    //  }
                    retry = true;
                }
            } while (retry);
            if (authenticators == null)
            {
                return new List<WinAuthAuthenticator>();
            }



            // save all the new authenticators
            foreach (var authenticator in authenticators)
            {


                //sync
                authenticator.Sync();

                // make sure there isn't a name clash
                //  int rename = 0;
                // string importedName = authenticator.Name;
                /* while (this.Config.Where(a => a.Name == importedName).Count() != 0)
                 {
                     importedName = authenticator.Name + " " + (++rename);
                 }
                 authenticator.Name = importedName;

                 // save off any new authenticators as a backup
                 WinAuthHelper.SaveToRegistry(this.Config, authenticator);
                 */
                // first time we prompt for protection and set out main settings from imported config
                /*  if (this.Config.Count == 0)
                  {
                      ChangePasswordForm form = new ChangePasswordForm();
                      form.PasswordType = Authenticator.PasswordTypes.Explicit;
                      if (form.ShowDialog(this) == System.Windows.Forms.DialogResult.OK)
                      {
                          this.Config.Yubi = form.Yubikey;
                          this.Config.PasswordType = form.PasswordType;
                          if ((this.Config.PasswordType & Authenticator.PasswordTypes.Explicit) != 0 && string.IsNullOrEmpty(form.Password) == false)
                          {
                              this.Config.Password = form.Password;
                          }
                      }
                  }*/

                // add to main list
                // this.Config.Add(authenticator);
            }

            return authenticators;

            //  SaveConfig(true);
            //  loadAuthenticatorList();

            // reset UI
            //  setAutoSize();
            //   introLabel.Visible = (this.Config.Count == 0);

            // reset hotkeys
            // HookHotkeys();
        }

        /// <summary>
        /// Import a v2 authenticator from an existing file name
        /// </summary>
        /// <param name="authenticatorFile">name of v2 xml file</param>
        private List<WinAuthAuthenticator> importAuthenticatorFromV2(string authenticatorFile)
        {
            bool retry = false;
            string password = null;
            bool needPassword = false;
            bool invalidPassword = false;
            List<WinAuthAuthenticator> authlist = new List<WinAuthAuthenticator>();
            try
            {
                WinAuthConfig config = WinAuthHelper.LoadConfig(authenticatorFile, password);
                if (config.Count == 0)
                {
                    return null;
                }

                // get the actual authenticator and ensure it is synced
                WinAuthAuthenticator importedAuthenticator = config[0];
                importedAuthenticator.Sync();


                authlist.Add(importedAuthenticator);



                // make sure there isn't a name clash
                /*  int rename = 0;
                  string importedName = importedAuthenticator.Name;
                  while (this.Config.Where(a => a.Name == importedName).Count() != 0)
                  {
                      importedName = importedAuthenticator.Name + " (" + (++rename) + ")";
                  }
                  importedAuthenticator.Name = importedName;
                  */
                // save off any new authenticators as a backup
                //   WinAuthHelper.SaveToRegistry(this.Config, importedAuthenticator);

                // first time we prompt for protection and set out main settings from imported config
                /*  if (this.Config.Count == 0)
                  {
                      this.Config.StartWithWindows = config.StartWithWindows;
                      this.Config.UseTrayIcon = config.UseTrayIcon;
                      this.Config.AlwaysOnTop = config.AlwaysOnTop;

                      ChangePasswordForm form = new ChangePasswordForm();
                      form.PasswordType = Authenticator.PasswordTypes.Explicit;
                    /*  if (form.ShowDialog(this) == System.Windows.Forms.DialogResult.OK)
                      {
                          this.Config.Yubi = form.Yubikey;
                          this.Config.PasswordType = form.PasswordType;
                          if ((this.Config.PasswordType & Authenticator.PasswordTypes.Explicit) != 0 && string.IsNullOrEmpty(form.Password) == false)
                          {
                              this.Config.Password = form.Password;
                          }
                      }*/
                //   }

                // add to main list
                // this.Config.Add(importedAuthenticator);
                //  SaveConfig(true);
                //  loadAuthenticatorList(importedAuthenticator);

                // reset UI
                //   setAutoSize();
                //   introLabel.Visible = (this.Config.Count == 0);

                // reset hotkeys
                //  HookHotkeys();

                needPassword = false;
                retry = false;
            }
            catch (EncrpytedSecretDataException)
            {
                needPassword = true;
                invalidPassword = false;
            }
            catch (BadYubiKeyException)
            {
                needPassword = true;
                invalidPassword = false;
            }
            catch (BadPasswordException)
            {
                needPassword = true;
                invalidPassword = true;
            }
            catch (Exception ex)
            {
                /*  if (ErrorDialog(this, strings.UnknownError + ": " + ex.Message, ex, MessageBoxButtons.RetryCancel) == System.Windows.Forms.DialogResult.Cancel)
                  {
                      return;
                  }*/
                needPassword = false;
                invalidPassword = false;
                retry = true;
            }

            //if (needPassword == true)
            //{
            //    GetPasswordForm form = new GetPasswordForm();
            //    form.InvalidPassword = invalidPassword;
            //  /*  var result = form.ShowDialog(this);
            //    if (result == DialogResult.Cancel)
            //    {
            //        return;
            //    }*/
            //    password = form.Password;
            //    retry = true;
            //}
            return authlist;
        }



    }
}
