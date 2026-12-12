using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using System.Threading.Tasks;

namespace SmartQQTest
{
    class ApiUrl
    {



        private String url;

        private String referer;

        public ApiUrl(String url, String referer)
        {
            this.url = url;
            this.referer = referer;
        }

        public String getUrl()
        {
            return url;
        }


        public String getReferer()
        {
            return referer;
        }

        public String buildUrl(params object[] allParams)
        {
            int i = 0;
            
            String url = this.url;
            

            foreach ( var p in allParams)
            {
                i++;
                url = url.Replace("{" + (i) + "}", p.ToString());
            }
            return url;
        }

        public  String getUserAgent()
        {
            return "Mozilla/5.0 (Windows NT 6.3; WOW64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/45.0.2454.101 Safari/537.36";
        }

        public override string ToString()
        {
            return this.url;
        }

        public String getOrigin()
        {
            return this.url.Substring(0, url.LastIndexOf("/"));
        }
    }
}

