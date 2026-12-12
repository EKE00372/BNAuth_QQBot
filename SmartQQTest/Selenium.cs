using CefSharp;
using CefSharp.WinForms;
using System;
using System.Collections.Generic;
using System.Collections.Specialized;
using System.ComponentModel;
using System.Data;
using System.Drawing;
using System.Linq;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Web;
using System.Windows.Forms;

namespace SmartQQTest
{
    public partial class Selenium : Form
    {

        private readonly SynchronizationContext _syncContext;

        private string _ticket;
        public string Ticket
        {
            get
            {
                return _ticket;
            }
        }


        public Selenium(string url)
        {
            InitializeComponent();

            _syncContext = SynchronizationContext.Current;


            CefSettingsBase settings = new CefSettings();
            settings.UserAgent = "Mozilla/5.0 (Linux; Android 8.0; Pixel 2 Build/OPD3.170816.012) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/86.0.4240.198 Mobile Safari/537.36";
            //settings.CefCommandLineArgs.Add("proxy-server", "[REDACTED]");
            CefSharp.Cef.Initialize(settings);

            BrowserSettings browserSetting = new CefSharp.BrowserSettings();
            browserSetting.LocalStorage = CefState.Enabled;
            browserSetting.WebGl = CefState.Enabled;
            browserSetting.Javascript = CefState.Enabled;
            

            this.chromiumWebBrowser1.BrowserSettings = browserSetting;
            this.chromiumWebBrowser1.Load(url);
            this.chromiumWebBrowser1.RequestHandler = new CustomRequestHandler(this);

            //this.label1.Text = url;
        }


        public class CustomResourceRequestHandler : CefSharp.Handler.ResourceRequestHandler
        {
            Selenium selenium;
            public CustomResourceRequestHandler(Selenium selenium)
            {
                this.selenium = selenium;
            }

            private readonly System.IO.MemoryStream memoryStream = new System.IO.MemoryStream();

            protected override IResponseFilter GetResourceResponseFilter(IWebBrowser chromiumWebBrowser, IBrowser browser, IFrame frame, IRequest request, IResponse response)
            {
                return new CefSharp.ResponseFilter.StreamResponseFilter(memoryStream);
            }

            protected override void OnResourceLoadComplete(IWebBrowser chromiumWebBrowser, IBrowser browser, IFrame frame, IRequest request, IResponse response, UrlRequestStatus status, long receivedContentLength)
            {
                //You can now get the data from the stream
                var bytes = memoryStream.ToArray();

                string json = System.Text.Encoding.UTF8.GetString(bytes);

                Entity.SeleniumResponse seleniumResponse = Newtonsoft.Json.JsonConvert.DeserializeObject<Entity.SeleniumResponse>(json);

                this.selenium._ticket = seleniumResponse.Ticket;

                this.selenium._syncContext.Post((state) =>
                {
                    try
                    {
                        this.selenium.chromiumWebBrowser1.GetBrowser().CloseBrowser(true);
                    }
                    catch
                    {

                    }

                    try
                    {
                        if (this.selenium.chromiumWebBrowser1 != null)
                        {

                            this.selenium.chromiumWebBrowser1.Dispose();
                        }
                    }
                    catch
                    {

                    }

                    this.selenium.DialogResult = DialogResult.OK;
                    this.selenium.Close();

                }, null);



                //this.selenium.Close();

            }
        }

        public static NameValueCollection GetQueryString(string queryString, Encoding encoding, bool isEncoded)
        {
            queryString = queryString.Replace("?", "");
            NameValueCollection result = new NameValueCollection(StringComparer.OrdinalIgnoreCase);
            if (!string.IsNullOrEmpty(queryString))
            {
                int count = queryString.Length;
                for (int i = 0; i < count; i++)
                {
                    int startIndex = i;
                    int index = -1;
                    while (i < count)
                    {
                        char item = queryString[i];
                        if (item == '=')
                        {
                            if (index < 0)
                            {
                                index = i;
                            }
                        }
                        else if (item == '&')
                        {
                            break;
                        }
                        i++;
                    }
                    string key = null;
                    string value = null;
                    if (index >= 0)
                    {
                        key = queryString.Substring(startIndex, index - startIndex);
                        value = queryString.Substring(index + 1, (i - index) - 1);
                    }
                    else
                    {
                        key = queryString.Substring(startIndex, i - startIndex);
                    }
                    if (isEncoded)
                    {
                        result[HttpUtility.UrlDecode(key, encoding)] = HttpUtility.UrlDecode(value, encoding);
                    }
                    else
                    {
                        result[key] = value;
                    }
                    if ((i == (count - 1)) && (queryString[i] == '&'))
                    {
                        result[key] = string.Empty;
                    }
                }
            }
            return result;
        }


        public class CustomRequestHandler : CefSharp.Handler.RequestHandler
        {
            Selenium selenium;
            public CustomRequestHandler(Selenium selenium)
            {
                this.selenium = selenium;
            }

            protected override IResourceRequestHandler GetResourceRequestHandler(IWebBrowser chromiumWebBrowser, IBrowser browser, IFrame frame, IRequest request, bool isNavigation, bool isDownload, string requestInitiator, ref bool disableDefaultHandling)
            {
                //Only intercept specific Url's


                //if (request.Url == "https://t.captcha.qq.com/cap_union_new_verify")
                //{
                //    return new CustomResourceRequestHandler(selenium);
                //}

                if (request.Url.StartsWith("jsbridge://CAPTCHA/onVerifyCAPTCHA"))
                {
                    Uri uri = new Uri(request.Url);

                    NameValueCollection querys = GetQueryString(uri.Query, Encoding.UTF8, true);

                    string json = querys["p"];

                    Entity.SeleniumResponse seleniumResponse = Newtonsoft.Json.JsonConvert.DeserializeObject<Entity.SeleniumResponse>(json);

                    this.selenium._ticket = seleniumResponse.Ticket;

                    this.selenium._syncContext.Post((state) =>
                    {
                        try
                        {
                            this.selenium.chromiumWebBrowser1.GetBrowser().CloseBrowser(true);
                        }
                        catch
                        {

                        }

                        try
                        {
                            if (this.selenium.chromiumWebBrowser1 != null)
                            {

                                this.selenium.chromiumWebBrowser1.Dispose();
                            }
                        }
                        catch
                        {

                        }

                        this.selenium.DialogResult = DialogResult.OK;
                        this.selenium.Close();

                    }, null);

                }


                //Default behaviour, url will be loaded normally.
                return null;
            }
        }

    }

}
