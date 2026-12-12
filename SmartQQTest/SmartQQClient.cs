using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using System.Threading.Tasks;
using System.Net;
using System.Web;
using System.IO;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;
using System.Threading;

namespace SmartQQTest
{
    public class SmartQQClient
    {
        Constant ApiURL = new Constant();

        private static CookieContainer cookieContainer = new CookieContainer();

        private static Dictionary<string, string> m_cookies = new Dictionary<string, string>();

        private static long MESSAGE_ID = 43690001;


        private static long Client_ID = 53999199;

        private string ptwebqq;
        private string vfwebqq;

        private string qrsig;

        private long uin;

        private String psessionid;

     //   public QQBot qb = new QQBot();


        //定义事件参数类
        public class FriendMessageEventArgs : EventArgs
        {
            public readonly string friendMessage;
            public FriendMessageEventArgs(string fMsg)
            {
                friendMessage = fMsg;
            }
        }

        //定义delegate
        public delegate void FriendMessageEventHandler(object sender, FriendMessageEventArgs e);
        //用event 关键字声明事件对象
        public event FriendMessageEventHandler friendMessageEvent;

        protected virtual void OnFriendMessageEvent(FriendMessageEventArgs e)
        {
            if (friendMessageEvent != null)
                friendMessageEvent(this, e);
        }

        //定义事件参数类
        public class GroupMessageEventArgs : EventArgs
        {
            public readonly GroupMessage groupMessage;
            public GroupMessageEventArgs(GroupMessage gMsg)
            {
                groupMessage = gMsg;
            }
        }

        //定义delegate
        public delegate void GroupMessageEventHandler(object sender, GroupMessageEventArgs e);
        //用event 关键字声明事件对象
        public event GroupMessageEventHandler groupMessageEvent;

        protected virtual void OnGroupMessageEvent(GroupMessageEventArgs e)
        {
            if (groupMessageEvent != null)
                groupMessageEvent(this, e);
        }



        //定义事件参数类
        public class DiscussMessageEventArgs : EventArgs
        {
            public readonly DiscussMessage discussMessage;
            public DiscussMessageEventArgs(DiscussMessage dMsg)
            {
                discussMessage = dMsg;
            }
        }

        //定义delegate
        public delegate void DiscussMessageEventHandler(object sender, DiscussMessageEventArgs e);
        //用event 关键字声明事件对象
        public event DiscussMessageEventHandler discussMessageEvent;

        protected virtual void OnDiscussMessageEvent(DiscussMessageEventArgs e)
        {
            if (discussMessageEvent != null)
                discussMessageEvent(this, e);
        }

        private static void ProcessCookies(CookieCollection cookies)
        {
            foreach (Cookie cookie in cookies)
            {
                if (m_cookies.ContainsKey(cookie.Name))
                {
                    m_cookies[cookie.Name] = cookie.Value;
                }
                else
                {
                    m_cookies.Add(cookie.Name, cookie.Value);
                }
                cookieContainer.Add(cookie);
            }
        }




        public Stream getQRCode()
        {
            // LOGGER.info("开始获取二维码");
            //发送请求的客户端
            //  CloseableHttpClient client = HttpClients.createDefault();
            //  String filePath = getClass().getResource("/").getPath().concat("qrcode.png");
            HttpWebRequest get = defaultHttpGet(ApiURL.GET_QE_CODE);

            using (HttpWebResponse httpWebResponse = (HttpWebResponse)get.GetResponse())
            {

                ProcessCookies(httpWebResponse.Cookies);

                Stream resstream = httpWebResponse.GetResponseStream();



                byte[] buffer = new byte[httpWebResponse.ContentLength];
                

                resstream.Read(buffer, 0, (int)httpWebResponse.ContentLength);

                Console.WriteLine("ContentType:" + httpWebResponse.ContentType);
                Console.WriteLine("ContentLength:" + httpWebResponse.ContentLength);

                //  string responseContent = streamReader.ReadToEnd();

                if (m_cookies.ContainsKey("qrsig"))
                {
                    qrsig = m_cookies["qrsig"];
                }
                else
                {
                    qrsig = "";
                }

                httpWebResponse.Close();

                return new MemoryStream(buffer);
            }


        }

        private static int hash33(String s)
        {
            int e = 0, i = 0, n = s.Length;
            for (; n > i; ++i)
                e += (e << 5) + Convert.ToInt32(s[i]);
            return 2147483647 & e;
        }

        public String verifyQRCode()
        {
            // LOGGER.info("等待扫描二维码");

            //发送请求的客户端
            //   CloseableHttpClient client = HttpClients.createDefault();



            //阻塞直到确认二维码认证成功
            while (true)
            {


                try
                {

                    HttpWebRequest get = defaultHttpGet(ApiURL.VERIFY_QR_CODE,hash33(qrsig));

                    HttpWebResponse httpWebResponse = (HttpWebResponse)get.GetResponse();

                    ProcessCookies(httpWebResponse.Cookies);


                    Stream resstream = httpWebResponse.GetResponseStream();


                    StreamReader sr = new StreamReader(resstream);


                    String responseText = sr.ReadToEnd();

                    Console.WriteLine(responseText);

                    if (responseText.Contains("成功"))
                    {
                        foreach (String content in responseText.Split(','))
                        {
                            //Console.WriteLine(content);
                            if (content.Trim('\'').StartsWith("http"))
                            {
                                return content.Trim('\'');
                            }
                        }
                    }
                    else if (responseText.Contains("已失效"))
                    {
                        return "二维码已失效";
                    }

                    httpWebResponse.Close();
                    sr.Close();

                    Thread.Sleep(1000);

                }
                catch (Exception ex)
                {

                    Console.WriteLine(ex.ToString());
                }



                //  sleep(1);
                /*    try (CloseableHttpResponse response = client.execute(get, context)) {
                        String responseText = getResponseText(response);
                        if (responseText.contains("成功"))
                        {
                            for (String content : responseText.split("','"))
                            {
                                if (content.startsWith("http"))
                                {
                                    return content;
                                }
                            }
                        }
                        else if (responseText.contains("已失效"))
                        {
                            LOGGER.info("二维码已失效，尝试重新获取二维码");
                            getQRCode();
                        }
                    } catch (IOException e)
                    {
                        LOGGER.error("校验二维码失败");
                    }*/
            }

        }




        public void getPtwebqq(String url)
        {
            Console.WriteLine("开始获取ptwebqq");
            //发送请求的客户端
            //  CloseableHttpClient client = HttpClients.createDefault();
            HttpWebRequest get = defaultHttpGet(ApiURL.GET_PTWEBQQ, url);


            try
            {
                HttpWebResponse httpWebResponse = (HttpWebResponse)get.GetResponse();
                ProcessCookies(httpWebResponse.Cookies);

                // Stream resstream = httpWebResponse.GetResponseStream();


                foreach (var cookie in m_cookies)
                {
                    Console.WriteLine("Cookie:" + cookie.Key + "=" + cookie.Value);
                    if (cookie.Key.Equals("ptwebqq"))
                    {
                        //   Console.WriteLine(cookie.Value);
                        this.ptwebqq = cookie.Value;
                    }
                }
                httpWebResponse.Close();
                /*  client.execute(get, context);
                  for (Cookie cookie : context.getCookieStore().getCookies())
                  {
                      if (cookie.getName().equals("ptwebqq"))
                      {
                          this.ptwebqq = cookie.getValue();
                      }
                  }*/
            }
            catch (Exception e)
            {

                Console.WriteLine("获取ptwebqq失败");
                getPtwebqq(url);
                //LOGGER.error("获取ptwebqq失败");
            }
        }

        public void getVfwebqq()
        {
            Console.WriteLine("开始获取vfwebqq");
            //发送请求的客户端
            //  CloseableHttpClient client = HttpClients.createDefault();
            HttpWebRequest get = defaultHttpGet(ApiURL.GET_VFWEBQQ, ptwebqq);
            try
            {
                HttpWebResponse httpWebResponse = (HttpWebResponse)get.GetResponse();
                ProcessCookies(httpWebResponse.Cookies);
                Stream resstream = httpWebResponse.GetResponseStream();


                StreamReader sr = new StreamReader(resstream);


                String responseText = sr.ReadToEnd();

                sr.Close();
                httpWebResponse.Close();

                Console.WriteLine(responseText);
                JObject responseJson = JObject.Parse(responseText);

                //  Console.WriteLine();

                // JSONObject responseJson = JSON.parseObject(getResponseText(response));
                this.vfwebqq = responseJson["result"]["vfwebqq"].ToString();
            }
            catch (Exception e)
            {
                Console.WriteLine("获取vfwebqq失败");
            }
        }


        public void getUinAndPsessionid()
        {
            Console.WriteLine("开始获取uin和psessionid");
            /* JSONObject r = new JSONObject();
             r.put("ptwebqq", ptwebqq);
             r.put("clientid", Client_ID);
             r.put("psessionid", "");
             r.put("status", "online");*/

            JObject r = new JObject();
            r.Add("ptwebqq", ptwebqq);
            r.Add("clientid", Client_ID);
            r.Add("psessionid", "");
            r.Add("status", "online");



            HttpWebRequest post = defaultHttpPost(ApiURL.GET_UIN_AND_PSESSIONID);


            /*   string PostForm = r.ToString().Trim().Replace(" ", "").Replace("\n", "").Replace("\r", "");


               post.ContentType = "application/x-www-form-urlencoded; charSet=utf-8";

               byte[] byteRequest;

               byteRequest = Encoding.UTF8.GetBytes("r=" + HttpUtility.UrlEncode(PostForm));

             //  Console.WriteLine(data);

              Console.WriteLine(HttpUtility.UrlEncode(PostForm));


               Stream rs = post.GetRequestStream();
               rs.Write(byteRequest, 0, byteRequest.Length);
               rs.Close();*/

            post = setEntity(post, "r", r);

            //Console.WriteLine(post.ToString());

            try
            {

                HttpWebResponse httpWebResponse = (HttpWebResponse)post.GetResponse();
                ProcessCookies(httpWebResponse.Cookies);
                Stream resstream = httpWebResponse.GetResponseStream();


                StreamReader sr = new StreamReader(resstream);


                String responseText = sr.ReadToEnd();

                sr.Close();
                httpWebResponse.Close();



                JObject responseJson = JObject.Parse(responseText);

                if (responseJson["retcode"].ToString() == "0")
                {

                    this.psessionid = responseJson["result"]["psessionid"].ToString();
                    this.uin = long.Parse(responseJson["result"]["uin"].ToString());

                }
                else
                {
                    Console.WriteLine("错误:" + responseJson["retcode"].ToString());

                }





                //  JSONObject responseJson = JSON.parseObject(getResponseText(response));
                //   this.psessionid = responseJson.getJSONObject("result").getString("psessionid");
                //   this.uin = responseJson.getJSONObject("result").getLongValue("uin");
            }
            catch (Exception e)
            {
                Console.WriteLine("获取uin和psessionid失败");
            }
        }

        public void /*List<FriendStatus>*/getFriendStatus()
        {
            Console.WriteLine("开始获取好友状态");
            HttpWebRequest get = defaultHttpGet(ApiURL.GET_FRIEND_STATUS, vfwebqq, psessionid);

            try
            {
                HttpWebResponse httpWebResponse = (HttpWebResponse)get.GetResponse();
                ProcessCookies(httpWebResponse.Cookies);
                Stream resstream = httpWebResponse.GetResponseStream();
                StreamReader sr = new StreamReader(resstream);


                String responseText = sr.ReadToEnd();

                sr.Close();
                httpWebResponse.Close();

                Console.WriteLine(responseText);
                // JObject responseJson = JObject.Parse(responseText);

                //  Console.WriteLine();

                // JSONObject responseJson = JSON.parseObject(getResponseText(response));
                //this.vfwebqq = responseJson["result"]["vfwebqq"].ToString();
            }
            catch (Exception e)
            {
                Console.WriteLine("获取好友状态失败");
            }
            //try (CloseableHttpClient client = HttpClients.createDefault();
            //CloseableHttpResponse response = client.execute(get, context)) {
            //    JSONObject responseJson = JSON.parseObject(getResponseText(response));
            //    if (0 == responseJson.getIntValue("retcode"))
            //    {
            //        return JSON.parseArray(responseJson.getJSONArray("result").toJSONString(), FriendStatus.class);
            //    } else {
            //        LOGGER.error("获取好友状态失败 retcode:" + responseJson.getIntValue("retcode"));
            //    }
            //    } catch (IOException e) {
            //        LOGGER.error("获取好友状态失败");
            //    }
            //return null;
        }

        public List<Group> getGroupList()
        {
            Console.WriteLine("开始获取群列表");
            JObject r = new JObject();
            r.Add("vfwebqq", vfwebqq);
            r.Add("hash", hash());
            try
            {
                //发送请求的客户端
                HttpWebRequest post = defaultHttpPost(ApiURL.GET_GROUP_LIST);

                post = setEntity(post, "r", r);


                // post.setEntity(new UrlEncodedFormEntity(Arrays.asList(new BasicNameValuePair("r", r.toJSONString()))));

                try
                {

                    /*(CloseableHttpClient client = HttpClients.createDefault();
                    CloseableHttpResponse response = client.execute(post, context)) */

                    HttpWebResponse httpWebResponse = (HttpWebResponse)post.GetResponse();
                    ProcessCookies(httpWebResponse.Cookies);
                    Stream resstream = httpWebResponse.GetResponseStream();
                    StreamReader sr = new StreamReader(resstream);
                    String responseText = sr.ReadToEnd();

                    sr.Close();

                    httpWebResponse.Close();

                    JObject responseJson = JObject.Parse(responseText);

                    /* if (responseJson["retcode"].ToString() == "0")
                     {
                         JToken gnamelist = responseJson["result"]["gnamelist"];


                         List<Group> glist = new List<Group>();

                         foreach (var g in gnamelist.Children())
                         {
                             glist.Add(new Group(g["gid"],g["name"],g["flag"],g["code"]));
                         }

                         return glist;

                     }
                     else
                     {

                         Console.WriteLine("错误:" + responseJson["retcode"].ToString());
                         Console.WriteLine("获取群列表失败");
                     }
                     */

                    try
                    {
                        JToken gnamelist = responseJson["result"]["gnamelist"];


                        List<Group> glist = new List<Group>();

                        foreach (var g in gnamelist.Children())
                        {
                            glist.Add(new Group(g["gid"], g["name"], g["flag"], g["code"]));
                        }

                        return glist;

                    }
                    catch (Exception ex)
                    {

                        Console.WriteLine("错误:" + ex.ToString());
                        Console.WriteLine("获取群列表失败");
                    }


                    // JSONObject responseJson = JSON.parseObject(getResponseText(response));
                    // return JSON.parseArray(responseJson.getJSONObject("result").getJSONArray("gnamelist").toJSONString(), Group.class);
                }
                catch (Exception e)
                {

                    Console.WriteLine("获取群列表失败");
                }
            }
            catch (Exception ex)
            {

                Console.WriteLine("获取群列表失败");
            }
            return new List<Group>();
        }

        public List<Discuss> getDiscussList()
        {
            Console.WriteLine("开始获取讨论组列表");

            HttpWebRequest get = defaultHttpGet(ApiURL.GET_DISCUSS_LIST, psessionid, vfwebqq);
            try
            {

                //   (CloseableHttpClient client = HttpClients.createDefault();
                //    CloseableHttpResponse response = client.execute(get, context))

                HttpWebResponse httpWebResponse = (HttpWebResponse)get.GetResponse();
                ProcessCookies(httpWebResponse.Cookies);
                Stream resstream = httpWebResponse.GetResponseStream();


                StreamReader sr = new StreamReader(resstream);


                String responseText = sr.ReadToEnd();

                sr.Close();
                httpWebResponse.Close();


                JObject responseJson = JObject.Parse(responseText);
                /* if (responseJson["retcode"].ToString().Equals("0"))
                 {

                     JToken dnamelist = responseJson["result"]["dnamelist"];


                     List<Discuss> dlist = new List<Discuss>();

                     foreach (var d in dnamelist.Children())
                     {
                         dlist.Add(new Discuss(d));
                     }

                     return dlist;

                     //  return JSON.parseArray(responseJson.getJSONObject("result").getJSONArray("dnamelist").toJSONString(), Discuss.class);
                 } else 
                 {
                     Console.WriteLine("错误:" + responseJson["retcode"].ToString());
                     Console.WriteLine("获取讨论组列表失败");
                 }*/


                try
                {



                    JToken dnamelist = responseJson["result"]["dnamelist"];


                    List<Discuss> dlist = new List<Discuss>();

                    foreach (var d in dnamelist.Children())
                    {
                        dlist.Add(new Discuss(d, 0));
                    }

                    return dlist;

                    //  return JSON.parseArray(responseJson.getJSONObject("result").getJSONArray("dnamelist").toJSONString(), Discuss.class);
                }
                catch (Exception ex)
                {
                    Console.WriteLine("错误:" + ex.ToString());
                    Console.WriteLine("获取讨论组列表失败");
                }


            }
            catch (Exception e)
            {
                Console.WriteLine(e.ToString());
                Console.WriteLine("获取讨论组列表失败");
            }
            return new List<Discuss>();
        }


        public void pollMessage()
        {
            Console.WriteLine("开始接受消息");


            while (true)
            {



                try
                {

                    JObject r = new JObject();
                    r.Add("ptwebqq", ptwebqq);
                    r.Add("clientid", Client_ID);
                    r.Add("psessionid", psessionid);
                    r.Add("key", "");

                    HttpWebRequest post = defaultHttpPost(ApiURL.POLL_MESSAGE);

                    post = setEntity(post, "r", r);
                    HttpWebResponse httpWebResponse = (HttpWebResponse)post.GetResponse();
                    ProcessCookies(httpWebResponse.Cookies);

                    //  JSONObject responseJson = JSON.parseObject(getResponseText(response));

                    Stream resstream = httpWebResponse.GetResponseStream();


                    StreamReader sr = new StreamReader(resstream);


                    String responseText = sr.ReadToEnd();

                    sr.Close();
                    httpWebResponse.Close();



                    JObject responseJson = JObject.Parse(responseText);

                    //  Console.WriteLine(responseText);

                    if (responseJson["retcode"].ToString().Equals("0"))
                    {

                        // Console.WriteLine(responseJson);

                        JToken array = responseJson["result"];

                        // Console.WriteLine(array.ToString());

                        for (int i = 0; array != null && i < array.Children().Count(); i++)
                        {
                            //  Console.WriteLine(array.Path);

                            //  Console.WriteLine(array[i].Path);

                            String type = array[i]["poll_type"].ToString();
                            // String type = message.getString("poll_type");
                            if ("message".Equals(type))
                            {
                                // callback.onMessage(new Message(message.getJSONObject("value")));
                            }
                            else if ("group_message".Equals(type))
                            {

                                GroupMessage gm = new GroupMessage(array[i]["value"]);


                                GroupMessageEventArgs gme = new GroupMessageEventArgs(gm);

                                OnGroupMessageEvent(gme);


                                //  GroupMessageResp gmr;

                                //  gmr.gm = gm;


                                //  gmr.sc = this;
                                //  Console.WriteLine(gm.groupId+":"+gm.userId+":"+gm.content);
                                ////  Console.WriteLine(gm.content);


                                //  Thread t = new Thread(new ParameterizedThreadStart(qb.GroupMessageHandler));

                                //  t.Start(gmr);

                                // callback.onGroupMessage(new GroupMessage(message.getJSONObject("value")));
                            }
                            else if ("discu_message".Equals(type))
                            {

                                DiscussMessage dm = new DiscussMessage(array[i]["value"]);

                                DiscussMessageEventArgs dme = new DiscussMessageEventArgs(dm);

                                OnDiscussMessageEvent(dme);

                                //DiscussMessageResp dmr;

                                //dmr.dm = dm;

                                //dmr.sc = this;

                                //Thread t = new Thread(new ParameterizedThreadStart(qb.DiscussMessageHandler));

                                //t.Start(dmr);


                                // callback.onDiscussMessage(new DiscussMessage(message.getJSONObject("value")));
                            }
                        }
                    }
                    else
                    {
                        Console.WriteLine("接受消息失败 retcode: " + responseJson["retcode"].ToString());
                    }
                }
                catch
                {
                    Console.WriteLine("暂时没有消息");
                }

            }

        }


        //public void pollMessage(Object gid)
        //{
        //    Console.WriteLine("开始接受消息");



        //    /*  if (pollMessageFuture != null)
        //      {
        //          pollMessageFuture.cancel(false);
        //      }*/
        //    //  pollMessageFuture = POOL.scheduleWithFixedDelay(new PollMessageTask(post, callback), 1, 1, TimeUnit.MILLISECONDS);


        //    while (true)
        //    {



        //        try
        //        {
        //            // CloseableHttpClient client = HttpClients.createDefault();
        //            // CloseableHttpResponse response = client.execute(post, context)


        //            JObject r = new JObject();
        //            r.Add("ptwebqq", ptwebqq);
        //            r.Add("clientid", Client_ID);
        //            r.Add("psessionid", psessionid);
        //            r.Add("key", "");

        //            HttpWebRequest post = defaultHttpPost(ApiURL.POLL_MESSAGE);

        //            post = setEntity(post, "r", r);

        //            HttpWebResponse httpWebResponse = (HttpWebResponse)post.GetResponse();
        //            ProcessCookies(httpWebResponse.Cookies);

        //            //  JSONObject responseJson = JSON.parseObject(getResponseText(response));

        //            Stream resstream = httpWebResponse.GetResponseStream();


        //            StreamReader sr = new StreamReader(resstream);


        //            String responseText = sr.ReadToEnd();

        //            sr.Close();
        //            httpWebResponse.Close();

        //            //Console.WriteLine(responseText);


        //            JObject responseJson = JObject.Parse(responseText);

        //            if (responseJson["retcode"].ToString().Equals("0"))
        //            {

        //                // Console.WriteLine(responseJson);

        //                JToken array = responseJson["result"];

        //                // Console.WriteLine(array.ToString());

        //                for (int i = 0; array != null && i < array.Children().Count(); i++)
        //                {
        //                    //  Console.WriteLine(array.Path);

        //                    //  Console.WriteLine(array[i].Path);

        //                    String type = array[i]["poll_type"].ToString();
        //                    // String type = message.getString("poll_type");
        //                    if ("message".Equals(type))
        //                    {
        //                        // callback.onMessage(new Message(message.getJSONObject("value")));
        //                    }
        //                    else if ("group_message".Equals(type))
        //                    {

        //                        GroupMessage gm = new GroupMessage(array[i]["value"]);


        //                        GroupMessageEventArgs gme = new GroupMessageEventArgs(gm);

        //                        OnGroupMessageEvent(gme);


        //                        //  GroupMessageResp gmr;

        //                        //  gmr.gm = gm;


        //                        //  gmr.sc = this;
        //                        //  Console.WriteLine(gm.groupId+":"+gm.userId+":"+gm.content);
        //                        ////  Console.WriteLine(gm.content);


        //                        //  Thread t = new Thread(new ParameterizedThreadStart(qb.GroupMessageHandler));

        //                        //  t.Start(gmr);

        //                        // callback.onGroupMessage(new GroupMessage(message.getJSONObject("value")));
        //                    }
        //                    else if ("discu_message".Equals(type))
        //                    {

        //                        DiscussMessage dm = new DiscussMessage(array[i]["value"]);

        //                        DiscussMessageEventArgs dme = new DiscussMessageEventArgs(dm);

        //                        OnDiscussMessageEvent(dme);

        //                        //DiscussMessageResp dmr;

        //                        //dmr.dm = dm;

        //                        //dmr.sc = this;

        //                        //Thread t = new Thread(new ParameterizedThreadStart(qb.DiscussMessageHandler));

        //                        //t.Start(dmr);


        //                        // callback.onDiscussMessage(new DiscussMessage(message.getJSONObject("value")));
        //                    }
        //                }
        //            }
        //            else
        //            {
        //                Console.WriteLine("接受消息失败 retcode: " + responseJson["retcode"].ToString());
        //            }
        //        }
        //        catch (Exception e)
        //        {
        //            //  Console.WriteLine(e.ToString());
        //            Console.WriteLine("暂时没有消息");
        //        }

        //    }



        //}

        int failCount = 0;
        public void sendMessageToGroup(long groupId, String msg)
        {
            if (failCount >= 3)
            {
                failCount = 0;
                return;
            }


            Console.WriteLine("开始发送群消息");


            Random rd = new Random(DateTime.UtcNow.Ticks.GetHashCode());

            MESSAGE_ID = rd.Next(1, 100000);

            string FontName = "宋体";
            string FontSize = "10";
            string FontColor = "000000";
            string BIU_SetValue = "0,0,0";

            JObject r = new JObject();
            r.Add("group_uin", groupId);

            string tempmsg = "00100msg00100";

            string contentStr = "[" + "\"" + tempmsg + "\",[\"font\",{\"name\": \"" + FontName + "\",\"size\": " + FontSize + ",\"style\": [" + BIU_SetValue + "],\"color\": \"" + FontColor + "\"}]]";



            r.Add("content", contentStr);  //注意这里虽然格式是Json，但是实际是String
            r.Add("face", 291);
            r.Add("clientid", Client_ID);
            r.Add("msg_id", Interlocked.Increment(ref MESSAGE_ID));
            r.Add("psessionid", psessionid);

            string PostForm = r.ToString().Trim().Replace(" ", "").Replace("\n", "").Replace("\r", "");

            Console.WriteLine("r=" + HttpUtility.UrlEncode(PostForm));

            //            return;





            try
            {

                HttpWebRequest post = SendMsgHttpPost(ApiURL.SEND_MESSAGE_TO_GROUP);




                post = setMsgEntity(post, "r", msg, r);




                HttpWebResponse httpWebResponse = (HttpWebResponse)post.GetResponse();
                ProcessCookies(httpWebResponse.Cookies);
                Stream resstream = httpWebResponse.GetResponseStream();


                StreamReader sr = new StreamReader(resstream);


                String responseText = sr.ReadToEnd();

                sr.Close();

                httpWebResponse.Close();

                //Console.WriteLine(responseText);

                JObject responseJson = JObject.Parse(responseText);

                if (responseJson["errCode"] != null)
                {

                    if (responseJson["errCode"].ToString().Equals("0"))
                    {

                        Console.WriteLine("发送群消息成功");
                        failCount = 0;
                        return;
                    }
                    else
                    {
                        Console.WriteLine("发送群消息失败");
                        Interlocked.Increment(ref failCount);
                        sendMessageToGroup(groupId, msg);
                    }
                    //  break;
                }
                else if (responseJson["retcode"] != null)
                {
                    if (responseJson["retcode"].ToString().Equals("100100"))
                    {

                        Console.WriteLine("发送群消息完成，结果未知.");
                        failCount = 0;
                        return;
                    }
                    Console.WriteLine(responseText);
                    Interlocked.Increment(ref failCount);
                    sendMessageToGroup(groupId, msg);

                }
                else if (responseJson["retCode"] != null)
                {
                    Console.WriteLine(responseText);
                    Interlocked.Increment(ref failCount);
                    sendMessageToGroup(groupId, msg);

                }
                else
                {
                    Console.WriteLine(responseJson.ToString());
                    Console.WriteLine("发送群消息失败");
                    Interlocked.Increment(ref failCount);
                    sendMessageToGroup(groupId, msg);
                    //  continue;
                }

            }
            catch (Exception e)
            {
                Console.WriteLine(e.ToString());
                Console.WriteLine("发送群消息失败");
                Interlocked.Increment(ref failCount);
                sendMessageToGroup(groupId, msg);
                // continue;

            }


        }

        public void sendMessageToDiscuss(long discussId, String msg, string fontColor)
        {

            if (failCount >= 3)
            {
                failCount = 0;
                return;
            }

            Console.WriteLine("开始发送讨论组消息");

            Random rd = new Random(DateTime.UtcNow.Ticks.GetHashCode());

            MESSAGE_ID = rd.Next(1, 100000);

            string FontName = "宋体";
            string FontSize = "10";
            string FontColor = fontColor;
            string BIU_SetValue = "0,0,0";

            JObject r = new JObject();
            r.Add("did", discussId);

            string tempmsg = "00100msg00100";

            string contentStr = "[" + "\"" + tempmsg + "\",[\"font\",{\"name\": \"" + FontName + "\",\"size\": " + FontSize + ",\"style\": [" + BIU_SetValue + "],\"color\": \"" + FontColor + "\"}]]";



            r.Add("content", contentStr);  //注意这里虽然格式是Json，但是实际是String
            r.Add("face", 291);
            r.Add("clientid", Client_ID);
            r.Add("msg_id", Interlocked.Increment(ref MESSAGE_ID));
            r.Add("psessionid", psessionid);

            Console.WriteLine();

            string PostForm = r.ToString().Trim().Replace(" ", "").Replace("\n", "").Replace("\r", "");

            Console.WriteLine(PostForm);

            //            return;






            try
            {

                HttpWebRequest post = SendMsgHttpPost(ApiURL.SEND_MESSAGE_TO_DISCUSS);




                post = setMsgEntity(post, "r", msg, r);



                HttpWebResponse httpWebResponse = (HttpWebResponse)post.GetResponse();
                ProcessCookies(httpWebResponse.Cookies);
                Stream resstream = httpWebResponse.GetResponseStream();


                StreamReader sr = new StreamReader(resstream);


                String responseText = sr.ReadToEnd();

                sr.Close();

                httpWebResponse.Close();

                Console.WriteLine(responseText);

                JObject responseJson = JObject.Parse(responseText);

                if (responseJson["errCode"] != null)
                {

                    if (responseJson["errCode"].ToString().Equals("0"))
                    {

                        Console.WriteLine("发送群消息成功");
                        failCount = 0;
                        return;
                    }
                    else
                    {

                        Interlocked.Increment(ref failCount);
                        Console.WriteLine("发送群消息失败");
                        sendMessageToDiscuss(discussId, msg, fontColor);
                    }
                    //  break;
                }
                else if (responseJson["retCode"] != null)
                {
                    if (responseJson["retCode"].ToString().Equals("0"))
                    {

                        Console.WriteLine("发送群消息成功");
                        failCount = 0;
                        return;
                    }
                    else
                    {

                        Console.WriteLine(responseJson["retCode"].ToString());

                        Interlocked.Increment(ref failCount);
                        sendMessageToDiscuss(discussId, msg, fontColor);
                    }


                }
                else if (responseJson["retcode"] != null)
                {
                    if (responseJson["retcode"].ToString().Equals("0"))
                    {

                        Console.WriteLine("发送群消息成功");
                        failCount = 0;
                        return;
                    }
                    else
                    {

                        Console.WriteLine(responseJson["retcode"].ToString());
                        Interlocked.Increment(ref failCount);
                        sendMessageToDiscuss(discussId, msg, fontColor);
                    }


                }
                else
                {
                    Console.WriteLine(responseJson.ToString());
                    Interlocked.Increment(ref failCount);
                    Console.WriteLine("发送群消息失败");
                    sendMessageToDiscuss(discussId, msg, fontColor);

                    //  continue;
                }
            }
            catch (Exception e)
            {
                Console.WriteLine(e.ToString());
                Interlocked.Increment(ref failCount);
                sendMessageToDiscuss(discussId, msg, fontColor);
                Console.WriteLine("发送群消息失败");
                // continue;
            }


        }


        public long getQQById(long id)
        {
            Console.WriteLine("开始获取QQ号");

            HttpWebRequest get = defaultHttpGet(ApiURL.GET_QQ_BY_ID, id, vfwebqq);
            try
            {

                //   (CloseableHttpClient client = HttpClients.createDefault();
                //    CloseableHttpResponse response = client.execute(get, context))


                Console.WriteLine(get.Address);

                HttpWebResponse httpWebResponse = (HttpWebResponse)get.GetResponse();
                ProcessCookies(httpWebResponse.Cookies);
                Stream resstream = httpWebResponse.GetResponseStream();


                StreamReader sr = new StreamReader(resstream);


                String responseText = sr.ReadToEnd();


                Console.WriteLine(responseText);

                JObject responseJson = JObject.Parse(responseText);

                if (responseJson["retcode"].ToString().Equals("0"))
                {
                    return long.Parse(responseJson["result"]["account"].ToString());
                }
                else
                {
                    Console.WriteLine("获取QQ号失败 retcode:" + responseJson["retcode"].ToString());
                }
            }
            catch (Exception e)
            {
                Console.WriteLine("获取QQ号失败");
            }
            return 0;
        }

        public string getFriendInfoById(long id)
        {
            Console.WriteLine("开始获取好友信息");

            HttpWebRequest get = defaultHttpGet(ApiURL.GET_FRIEND_INFO, id, vfwebqq, psessionid);
            try
            {

                //   (CloseableHttpClient client = HttpClients.createDefault();
                //    CloseableHttpResponse response = client.execute(get, context))


                Console.WriteLine(get.Address);

                HttpWebResponse httpWebResponse = (HttpWebResponse)get.GetResponse();
                ProcessCookies(httpWebResponse.Cookies);
                Stream resstream = httpWebResponse.GetResponseStream();


                StreamReader sr = new StreamReader(resstream);


                String responseText = sr.ReadToEnd();


                Console.WriteLine(responseText);

                return responseText;


                //JObject responseJson = JObject.Parse(responseText);

                //if (responseJson["retcode"].ToString().Equals("0"))
                //{
                //    return long.Parse(responseJson["result"]["account"].ToString());
                //}
                //else
                //{
                //    Console.WriteLine("获取QQ号失败 retcode:" + responseJson["retcode"].ToString());
                //}
            }
            catch (Exception e)
            {
                Console.WriteLine("获取QQ号失败");
            }
            return "";
        }

        public string getGroupInfoByCode(long gcode)
        {
            Console.WriteLine("开始获取群信息");

            HttpWebRequest get = defaultHttpGet(ApiURL.GET_GROUP_INFO, gcode, vfwebqq);
            try
            {

                //   (CloseableHttpClient client = HttpClients.createDefault();
                //    CloseableHttpResponse response = client.execute(get, context))


                Console.WriteLine(get.Address);

                HttpWebResponse httpWebResponse = (HttpWebResponse)get.GetResponse();
                ProcessCookies(httpWebResponse.Cookies);
                Stream resstream = httpWebResponse.GetResponseStream();


                StreamReader sr = new StreamReader(resstream);


                String responseText = sr.ReadToEnd();


                Console.WriteLine(responseText);

                return responseText;


                //JObject responseJson = JObject.Parse(responseText);

                //if (responseJson["retcode"].ToString().Equals("0"))
                //{
                //    return long.Parse(responseJson["result"]["account"].ToString());
                //}
                //else
                //{
                //    Console.WriteLine("获取QQ号失败 retcode:" + responseJson["retcode"].ToString());
                //}
            }
            catch (Exception e)
            {
                Console.WriteLine("获取QQ号失败");
            }
            return "";
        }


        private String hash()
        {
            return hash(uin, ptwebqq);
        }

        private static String hash(long x, String K)
        {
            int[] N = new int[4];
            for (int T = 0; T < K.Length; T++)
            {
                N[T % 4] ^= K[T];
            }
            String[] U = { "EC", "OK" };
            long[] V = new long[4];
            V[0] = x >> 24 & 255 ^ U[0][0];
            V[1] = x >> 16 & 255 ^ U[0][1];
            V[2] = x >> 8 & 255 ^ U[1][0];
            V[3] = x & 255 ^ U[1][1];

            long[] U1 = new long[8];

            for (int T = 0; T < 8; T++)
            {
                U1[T] = T % 2 == 0 ? N[T >> 1] : V[T >> 1];
            }

            String[] N1 = { "0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "A", "B", "C", "D", "E", "F" };
            String V1 = "";
            foreach (long aU1 in U1)
            {
                V1 += N1[(int)((aU1 >> 4) & 15)];
                V1 += N1[(int)(aU1 & 15)];
            }
            return V1;
        }

        private HttpWebRequest setEntity(HttpWebRequest post, string name, JObject json)
        {

            string PostForm = json.ToString().Trim().Replace(" ", "").Replace("\n", "").Replace("\r", "");

            post.ContentType = "application/x-www-form-urlencoded; charSet=utf-8";

            byte[] byteRequest;

            byteRequest = Encoding.UTF8.GetBytes(name + "=" + HttpUtility.UrlEncode(PostForm));

            // Console.WriteLine(HttpUtility.UrlEncode(PostForm));

            Stream rs = post.GetRequestStream();
            rs.Write(byteRequest, 0, byteRequest.Length);
            rs.Close();

            return post;
        }

        private HttpWebRequest setMsgEntity(HttpWebRequest post, string name, string msg, JObject json)
        {

            string PostForm = json.ToString().Trim().Replace(" ", "").Replace("\n", "").Replace("\r", "");

            post.ContentType = "application/x-www-form-urlencoded; charSet=utf-8";

            byte[] byteRequest;

            byteRequest = Encoding.UTF8.GetBytes(name + "=" + HttpUtility.UrlEncode(PostForm).Replace("00100msg00100", HttpUtility.UrlEncode(msg)));

            // Console.WriteLine(HttpUtility.UrlEncode(PostForm));

            Stream rs = post.GetRequestStream();
            rs.Write(byteRequest, 0, byteRequest.Length);
            rs.Close();

            return post;
        }


        private static HttpWebRequest defaultHttpGet(ApiUrl apiUrl, params object[] allParams)
        {
            String url = apiUrl.buildUrl(allParams);
            HttpWebRequest get = (HttpWebRequest)WebRequest.Create(url);
            get.Method = "GET";
            get.Timeout = 600000;
            get.Accept = "*/*";
            get.KeepAlive = true;
            get.AllowAutoRedirect = true;
            get.CookieContainer = cookieContainer;
            if (apiUrl.getReferer() != null)
            {
                //get.Headers.Add("Referer", apiUrl.getReferer());
                get.Referer = apiUrl.getReferer();
            }

            // get.Headers.Add("User-Agent", apiUrl.getUserAgent());

            get.UserAgent = apiUrl.getUserAgent();
            return get;
        }

        //默认的http post
        private static HttpWebRequest defaultHttpPost(ApiUrl apiUrl, params object[] allParams)
        {
            HttpWebRequest post = (HttpWebRequest)WebRequest.Create(apiUrl.getUrl());
            post.Method = "POST";
            post.Timeout = 10000;
            post.Accept = "*/*";
            post.KeepAlive = true;
            post.CookieContainer = cookieContainer;
            post.AllowAutoRedirect = true;
            post.AllowWriteStreamBuffering = true;
            if (apiUrl.getReferer() != null)
            {
                //   post.Headers.Add("Referer", apiUrl.getReferer());
                post.Referer = apiUrl.getReferer();
            }

            //post.setEntity(new UrlEncodedFormEntity(Arrays.asList(params), Charset.forName("UTF-8")));

            // post.Headers.Add("Origin", apiUrl.getOrigin()) ;
            // post.Headers.Add("User-Agent", apiUrl.getUserAgent());
            post.UserAgent = apiUrl.getUserAgent();

            return post;
        }

        private static HttpWebRequest SendMsgHttpPost(ApiUrl apiUrl, params object[] allParams)
        {
            HttpWebRequest post = (HttpWebRequest)WebRequest.Create(apiUrl.getUrl());
            post.Method = "POST";
            post.Timeout = 5000;
            post.Accept = "*/*";
            post.KeepAlive = true;
            post.CookieContainer = cookieContainer;
            post.AllowAutoRedirect = true;
            post.AllowWriteStreamBuffering = true;
            if (apiUrl.getReferer() != null)
            {
                //   post.Headers.Add("Referer", apiUrl.getReferer());
                post.Referer = apiUrl.getReferer();
            }

            //post.setEntity(new UrlEncodedFormEntity(Arrays.asList(params), Charset.forName("UTF-8")));

            // post.Headers.Add("Origin", apiUrl.getOrigin()) ;
            // post.Headers.Add("User-Agent", apiUrl.getUserAgent());
            post.UserAgent = apiUrl.getUserAgent();

            return post;
        }
    }
}
