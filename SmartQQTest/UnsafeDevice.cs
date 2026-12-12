using CefSharp;
using CefSharp.WinForms;
using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Data;
using System.Drawing;
using System.Linq;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;

namespace SmartQQTest
{
    public partial class UnsafeDevice : Form
    {

        private readonly SynchronizationContext _syncContext;

        public UnsafeDevice(string url)
        {
            InitializeComponent();

            _syncContext = SynchronizationContext.Current;


            CefSettingsBase settings = new CefSettings();
            settings.UserAgent = "Mozilla/5.0 (Linux; Android 8.0; Pixel 2 Build/OPD3.170816.012) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/86.0.4240.198 Mobile Safari/537.36";
            CefSharp.Cef.Initialize(settings);

            BrowserSettings browserSetting = new CefSharp.BrowserSettings();
            browserSetting.LocalStorage = CefState.Enabled;
            browserSetting.WebGl = CefState.Enabled;
            browserSetting.Javascript = CefState.Enabled;

            this.chromiumWebBrowser1.Load(url);
            this.chromiumWebBrowser1.RequestHandler = new CustomRequestHandler(this);

        }

        //public class CustomResourceRequestHandler : CefSharp.Handler.ResourceRequestHandler
        //{
        //    UnsafeDevice unsafeDevice;
        //    public CustomResourceRequestHandler(UnsafeDevice unsafeDevice)
        //    {
        //        this.unsafeDevice = unsafeDevice;
        //    }

        //    private readonly System.IO.MemoryStream memoryStream = new System.IO.MemoryStream();

        //    protected override IResponseFilter GetResourceResponseFilter(IWebBrowser chromiumWebBrowser, IBrowser browser, IFrame frame, IRequest request, IResponse response)
        //    {
        //        return new CefSharp.ResponseFilter.StreamResponseFilter(memoryStream);
        //    }

        //    protected override void OnResourceLoadComplete(IWebBrowser chromiumWebBrowser, IBrowser browser, IFrame frame, IRequest request, IResponse response, UrlRequestStatus status, long receivedContentLength)
        //    {
        //        //You can now get the data from the stream
        //        var bytes = memoryStream.ToArray();

        //        string json = System.Text.Encoding.UTF8.GetString(bytes);

        //        //Entity.SeleniumResponse seleniumResponse = Newtonsoft.Json.JsonConvert.DeserializeObject<Entity.SeleniumResponse>(json);

        //        //this.unsafeDevice._ticket = seleniumResponse.Ticket;

        //        //this.selenium.DialogResult = DialogResult.OK;

        //        //this.selenium.Close();

        //    }
        //}

        public class CustomRequestHandler : CefSharp.Handler.RequestHandler
        {
            UnsafeDevice unsafeDevice;
            public CustomRequestHandler(UnsafeDevice unsafeDevice)
            {
                this.unsafeDevice = unsafeDevice;
            }

            protected override IResourceRequestHandler GetResourceRequestHandler(IWebBrowser chromiumWebBrowser, IBrowser browser, IFrame frame, IRequest request, bool isNavigation, bool isDownload, string requestInitiator, ref bool disableDefaultHandling)
            {
                //Only intercept specific Url's


                //Console.WriteLine(request.Url);

                if (request.Url.EndsWith("/assets/images/ok.svg") )
                {

                    this.unsafeDevice._syncContext.Post((state) =>
                    {

                        try
                        {
                            this.unsafeDevice.chromiumWebBrowser1.GetBrowser().CloseBrowser(true);
                        }
                        catch
                        {

                        }

                        try
                        {
                            if (this.unsafeDevice.chromiumWebBrowser1 != null)
                            {

                                this.unsafeDevice.chromiumWebBrowser1.Dispose();
                            }
                        }
                        catch
                        {

                        }

                        this.unsafeDevice.DialogResult = DialogResult.OK;
                        this.unsafeDevice.Close();

                    }, null);


                    //this.unsafeDevice.chromiumWebBrowser1.Dispose();

                    //this.unsafeDevice.DialogResult = DialogResult.OK;

                    return null;
                   // return new CustomResourceRequestHandler(unsafeDevice);
                }

                //Default behaviour, url will be loaded normally.
                return null;
            }
        }
    }
}
