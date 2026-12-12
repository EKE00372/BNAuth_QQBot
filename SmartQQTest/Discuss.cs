using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using System.Threading.Tasks;
using Newtonsoft.Json.Linq;

namespace SmartQQTest
{
    public class Discuss
    {

        public long DiscussID { get; set; }

        public String DiscussName { get; set; }

        public DateTime LastTimeReq { get; set; }


        public Discuss(long DiscussID, string DiscussName)
        {
            this.DiscussID = DiscussID;
            this.DiscussName = DiscussName;
            this.LastTimeReq = DateTime.MinValue;
        }


        public override string ToString()
        {
            return string.Format("{0}({1})", DiscussName, DiscussID);
        }
    }

}
